#!/usr/bin/env node
/**
 * Deploy to CAMT from this machine: build this checkout, send the image through the Portainer API,
 * point the stack at it, and wait until the site answers with the new commit
 * (docs/wiki/deploy-camt/docker-portainer-guide.md). Nothing changes without --apply.
 * Deploying is always done by a person, from their machine. GitLab CI only builds images
 * (.gitlab-ci.yml) and pushes them to the project's container registry.
 *
 *   npm run deploy:camt                        # show what is running and what would be deployed
 *   npm run deploy:camt -- --apply             # type check -> build -> upload -> deploy
 *   npm run deploy:camt -- --from-registry     # dry run with the image CI built for this commit
 *   npm run deploy:camt -- --from-registry --apply
 *   npm run deploy:camt -- --build-only        # check and build here, touch nothing on CAMT
 *
 * The image is tagged with the version in package.json. A version that already exists on the server
 * is never rebuilt from another commit: bump the version first.
 *
 * Going back:
 *   node scripts/deploy/camt-direct-deploy.cjs rollback --no-proxy                         # list images
 *   node scripts/deploy/camt-direct-deploy.cjs rollback --tag 0.32.2 --no-proxy --apply
 *
 * Needs: Docker running on this machine (for --apply), and a Portainer API key.
 * --from-registry reads REGISTRY_USER / REGISTRY_TOKEN (a deploy token with read_registry) from the
 * environment or .secrets/config/.env.registry, logs in for the pull and logs out again. Without
 * them it relies on an existing `docker login`.
 * Options: --skip-checks    do not type check first
 *          --from-registry [tag]   default tag: the first 7 characters of the commit checked out
 *          --registry-env FILE     default .secrets/config/.env.registry
 *          --local-pull     with --from-registry: download the image here and upload it, instead of
 *                           letting CAMT pull it (used automatically if CAMT cannot reach the registry)
 *          --tag NAME       with --build-only: the name to give the image
 *          --no-proxy       connect to Portainer directly (default: VPN SOCKS proxy 127.0.0.1:1080)
 *          --proxy host:port
 *          --env FILE       default .secrets/config/.env.gitlab-pipeline (PORTAINER_URL, PORTAINER_API_KEY, PORTAINER_STACK_ID)
 *
 * The stack file is sent back unchanged, and so are its variables except DOCKERHUB_IMAGE.
 */
'use strict';
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');

const APP_CONTAINER = 'ageconnect-ml-318';
const STACK_NAME = 'ageconnect-ml-318';
const IMAGE_VARIABLE = 'DOCKERHUB_IMAGE'; // the stack file takes its image from this variable
const HEALTH_URL = 'https://ageconnect.camt.cmu.ac.th/api/health';
const REVISION_LABEL = 'org.opencontainers.image.revision';
const REGISTRY_IMAGE = process.env.DEPLOY_REGISTRY_IMAGE || 'registry.gitlab.com/camtcmu/naplab/group_ml/media-literacy';

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const value = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};
const log = (...x) => console.log(...x);
class Stop extends Error {}
const short = (sha) => (sha ? sha.slice(0, 8) : 'unknown');

let env;
let proxyArgs;
const readEnvFile = (file) => Object.fromEntries(
  fs.readFileSync(file, 'utf8').split(/\r?\n/)
    .map((l) => l.match(/^([A-Za-z_]\w*)=(.*)$/)).filter(Boolean)
    .map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, '')]),
);

function setup() {
  const file = value('env', '.secrets/config/.env.gitlab-pipeline');
  if (!fs.existsSync(file)) throw new Stop(`env file not found: ${file}`);
  env = readEnvFile(file);
  for (const key of ['PORTAINER_URL', 'PORTAINER_API_KEY', 'PORTAINER_STACK_ID']) {
    if (!env[key]) throw new Stop(`${key} missing in ${file}`);
  }
  proxyArgs = flag('no-proxy') ? [] : ['--socks5-hostname', value('proxy', '127.0.0.1:1080')];
}

/** Portainer request through curl (it can use the VPN's SOCKS proxy). The API key goes through stdin. */
function request(method, urlPath, { args = [], seconds = 60, headers = [] } = {}) {
  const r = cp.spawnSync(
    'curl',
    ['-s', '-S', '-m', String(seconds), '-X', method, '-K', '-', '-w', '\n%{http_code}', ...proxyArgs, ...args, env.PORTAINER_URL.replace(/\/+$/, '') + urlPath],
    { input: [`X-API-Key: ${env.PORTAINER_API_KEY}`, ...headers].map((h) => `header = "${h}"\n`).join(''), encoding: 'utf8', maxBuffer: 1 << 27 },
  );
  if (r.status !== 0) throw new Stop(`cannot reach Portainer: ${r.stderr.trim()} ${flag('no-proxy') ? '' : '(is the VPN proxy up? start it with `cmu-vpn-proxy`, or use --no-proxy when on the CMU network)'}`);
  const cut = r.stdout.lastIndexOf('\n');
  const text = r.stdout.slice(0, cut);
  let body = text;
  try { body = JSON.parse(text); } catch {}
  return { code: Number(r.stdout.slice(cut + 1)), body, text };
}
function expect(response, codes, what) {
  if (!codes.includes(response.code)) throw new Stop(`${what}: HTTP ${response.code} ${response.text.slice(0, 300)}`);
  return response.body;
}

let stack;
let docker;
function readStack() {
  stack = expect(request('GET', `/api/stacks/${env.PORTAINER_STACK_ID}`), [200], 'read stack');
  if (stack.Name !== STACK_NAME) throw new Stop(`stack ${env.PORTAINER_STACK_ID} is ${stack.Name}, expected ${STACK_NAME}`);
  docker = `/api/endpoints/${stack.EndpointId}/docker`;
}
function serverImage(ref) {
  const r = request('GET', `${docker}/images/${encodeURIComponent(ref)}/json`);
  return r.code === 200 ? r.body : null;
}
const revisionOf = (image) => image?.Config?.Labels?.[REVISION_LABEL];

function running() {
  const container = expect(request('GET', `${docker}/containers/${APP_CONTAINER}/json`), [200], 'inspect app container');
  const ref = container.Config.Image; // e.g. naplabstudio/media-literacy:latest
  const colon = ref.lastIndexOf(':');
  return { ref, repo: colon > ref.lastIndexOf('/') ? ref.slice(0, colon) : ref, imageId: container.Image, revision: revisionOf(serverImage(container.Image)) };
}

function tagOnServer(imageId, repo, tag) {
  expect(request('POST', `${docker}/images/${imageId}/tag?repo=${encodeURIComponent(repo)}&tag=${tag}`), [201], `tag ${repo}:${tag}`);
}

/** The stack variables with only the image changed. */
function withImage(variables, image) {
  const matches = variables.filter((v) => v.name === IMAGE_VARIABLE).length;
  if (matches !== 1) throw new Stop(`expected one ${IMAGE_VARIABLE} variable in the stack, found ${matches}`);
  return variables.map((v) => (v.name === IMAGE_VARIABLE ? { ...v, value: image } : v));
}

/** Redeploys the stack's own file with `image`, which must already be on the server. */
function redeploy(image) {
  const file = expect(request('GET', `/api/stacks/${env.PORTAINER_STACK_ID}/file`), [200], 'read stack file').StackFileContent;
  const payload = path.join(os.tmpdir(), `camt-stack-${process.pid}.json`);
  fs.writeFileSync(payload, JSON.stringify({ stackFileContent: file, env: withImage(stack.Env || [], image), prune: false, pullImage: false }), { mode: 0o600 });
  try {
    expect(
      request('PUT', `/api/stacks/${env.PORTAINER_STACK_ID}?endpointId=${stack.EndpointId}`, {
        args: ['--data-binary', `@${payload.replace(/\\/g, '/')}`, '-H', 'Content-Type: application/json'],
        seconds: 300,
      }),
      [200],
      'update stack',
    );
  } finally {
    fs.rmSync(payload, { force: true });
  }
}

async function waitForSite(revision) {
  let last = '';
  for (let i = 0; i < 40; i++) {
    // the site is only reachable from the CMU network, so go through the same VPN proxy as Portainer
    const r = cp.spawnSync('curl', ['-s', '-m', '8', ...proxyArgs, HEALTH_URL], { encoding: 'utf8' });
    last = r.stdout;
    try {
      const health = JSON.parse(r.stdout);
      if (health.ok && revision.startsWith(health.commit)) return log(`site is serving ${health.commit} (built ${health.builtAt})`);
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Stop(`the site did not switch to ${short(revision)}; last answer: ${last.slice(0, 200)}`);
}

const git = (...args) => {
  const r = cp.spawnSync('git', args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Stop(`git ${args.join(' ')}: ${r.stderr.trim()}`);
  return r.stdout.trim();
};

/** The commit in this checkout. Uncommitted changes are refused: the site must say exactly what it runs. */
function checkout() {
  const dirty = git('status', '--porcelain');
  if (dirty) throw new Stop(`commit your changes first; uncommitted:\n${dirty.split('\n').slice(0, 8).join('\n')}`);
  return { sha: git('rev-parse', 'HEAD'), branch: git('rev-parse', '--abbrev-ref', 'HEAD') };
}

/** main is the record of what has been released. */
function warnIfNotOnMain(sha) {
  cp.spawnSync('git', ['fetch', '-q', 'origin', 'main']);
  if (cp.spawnSync('git', ['merge-base', '--is-ancestor', sha, 'origin/main']).status !== 0) {
    log('note: this commit is not in origin/main. Merge it when it is final.');
  }
}

/** The image CI pushed for a commit (same tag rule as .gitlab-ci.yml). */
const registryRef = (sha, tag) => `${REGISTRY_IMAGE}:${tag || sha.slice(0, 7)}`;

/** REGISTRY_USER / REGISTRY_TOKEN from the environment or the secrets file; null when neither has them. */
function registryLogin() {
  const file = value('registry-env', '.secrets/config/.env.registry');
  const fromFile = fs.existsSync(file) ? readEnvFile(file) : {};
  const user = process.env.REGISTRY_USER || fromFile.REGISTRY_USER;
  const token = process.env.REGISTRY_TOKEN || fromFile.REGISTRY_TOKEN;
  if (!user && !token) return null;
  if (!user || !token) throw new Stop(`set both REGISTRY_USER and REGISTRY_TOKEN (${file})`);
  return { user, token };
}

/** `docker pull`, logged in only for its duration. The token goes through stdin. */
function dockerPull(from) {
  const login = registryLogin();
  const host = from.split('/')[0];
  if (login) {
    const r = cp.spawnSync('docker', ['login', host, '-u', login.user, '--password-stdin'], { input: login.token, encoding: 'utf8' });
    if (r.status !== 0) throw new Stop(`cannot log in to ${host}: ${r.stderr.trim()}`);
  }
  try {
    return cp.spawnSync('docker', ['pull', '--platform', 'linux/amd64', from], { stdio: 'inherit' }).status === 0;
  } finally {
    if (login) cp.spawnSync('docker', ['logout', host]);
  }
}

/** Pull CI's image and name it `ref`, refusing one that was not built from `sha`. */
function pullFromRegistry(ref, sha) {
  const from = registryRef(sha, value('from-registry'));
  log(`pulling ${from} ...`);
  if (!dockerPull(from)) throw new Stop(`cannot pull ${from} (did CI build this commit? is the registry token set?)`);
  const r = cp.spawnSync('docker', ['image', 'inspect', '-f', `{{index .Config.Labels "${REVISION_LABEL}"}}`, from], { encoding: 'utf8' });
  const built = r.stdout.trim();
  if (built !== sha) throw new Stop(`${from} was built from ${short(built)}, but this checkout is ${short(sha)}; nothing was deployed`);
  if (cp.spawnSync('docker', ['tag', from, ref], { stdio: 'inherit' }).status !== 0) throw new Stop(`cannot tag ${from} as ${ref}`);
}

/**
 * Ask CAMT to pull CI's image itself through the Portainer API: only small requests cross the VPN,
 * instead of a 2 GB download here and the same 2 GB upload back. Returns false when CAMT cannot do it
 * (no route to the registry, bad token ...) so the caller can fall back to pulling here and uploading.
 */
function serverPull(ref, sha) {
  const from = registryRef(sha, value('from-registry'));
  const colon = from.lastIndexOf(':');
  const repo = from.slice(0, colon);
  const tag = from.slice(colon + 1);
  const login = registryLogin();
  const auth = Buffer.from(JSON.stringify(login
    ? { username: login.user, password: login.token, serveraddress: from.split('/')[0] }
    : {})).toString('base64');
  log(`asking CAMT to pull ${from} itself ...`);
  const r = request('POST', `${docker}/images/create?fromImage=${encodeURIComponent(repo)}&tag=${encodeURIComponent(tag)}`, {
    headers: [`X-Registry-Auth: ${auth}`],
    seconds: 1800,
  });
  // the pull streams JSON lines and can fail after an HTTP 200
  if (r.code !== 200 || /"error(Detail)?"\s*:/.test(r.text)) {
    const why = (r.text.match(/"error"\s*:\s*"([^"]*)"/) || [])[1] || `HTTP ${r.code}`;
    log(`CAMT could not pull it (${why.slice(0, 160)})`);
    return false;
  }
  const image = serverImage(from);
  if (!image) { log('CAMT reported success but does not have the image'); return false; }
  const built = revisionOf(image);
  if (built !== sha) throw new Stop(`${from} was built from ${short(built)}, but this checkout is ${short(sha)}; nothing was deployed`);
  const colonRef = ref.lastIndexOf(':');
  tagOnServer(image.Id, ref.slice(0, colonRef), ref.slice(colonRef + 1));
  log('CAMT pulled the image itself (nothing was downloaded or uploaded from here)');
  return true;
}

/** Build the checked-out commit into `ref`. */
function build(ref, sha) {
  if (!flag('skip-checks')) {
    log('type check ...');
    // run the project's own compiler with this Node: no shell needed, also on Windows
    const r = cp.spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit'], { stdio: 'inherit' });
    if (r.status !== 0) throw new Stop('type check failed; nothing was deployed');
  }
  log('building the image (a few minutes) ...');
  const r = cp.spawnSync(
    'docker',
    ['build', '--platform', 'linux/amd64', '-f', 'docker/Dockerfile',
      '--build-arg', `BUILD_SHA=${sha.slice(0, 8)}`, '--build-arg', `BUILT_AT=${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}`,
      '--label', `${REVISION_LABEL}=${sha}`, '-t', ref, '.'],
    { stdio: 'inherit' },
  );
  if (r.status !== 0) throw new Stop('docker build failed; nothing was deployed');
}

async function upload(ref) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'camt-image-'));
  const archive = path.join(dir, 'image.tar.gz');
  try {
    const save = cp.spawn('docker', ['save', ref], { stdio: ['ignore', 'pipe', 'inherit'] });
    const saved = new Promise((resolve, reject) => save.on('error', reject).on('close', (code) => (code ? reject(new Stop('docker save failed')) : resolve())));
    await Promise.all([pipeline(save.stdout, zlib.createGzip({ level: 1 }), fs.createWriteStream(archive)), saved]);

    log(`uploading ${(fs.statSync(archive).size / 1e6).toFixed(0)} MB ...`);
    expect(
      request('POST', `${docker}/images/load?quiet=1`, { args: ['--upload-file', archive, '-H', 'Content-Type: application/x-tar'], seconds: 1800 }),
      [200],
      'load image',
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const appVersion = () => JSON.parse(fs.readFileSync('package.json', 'utf8')).version;

async function deploy() {
  const source = checkout();
  const want = source.sha;
  const version = appVersion();
  if (flag('build-only')) {
    const ref = value('tag', 'media-literacy:build-check');
    build(ref, want);
    return log(`built ${short(want)} as ${ref}; nothing was sent to CAMT`);
  }

  const now = running();
  const target = `${now.repo}:${version}`;
  log(`running on CAMT : ${short(now.revision)} (${now.ref})`);
  log(`to deploy       : ${short(want)} as ${target} (branch ${source.branch})`);

  const onServer = serverImage(target);
  if (onServer && revisionOf(onServer) !== want) {
    throw new Stop(`${target} already exists, built from ${short(revisionOf(onServer))}. Bump the version in package.json.`);
  }
  if (onServer && now.ref === target && now.revision === want) return log('nothing to do: that version is already running');
  warnIfNotOnMain(want);
  // with --apply CAMT pulls the image itself; only if that fails is it downloaded here and uploaded.
  // A dry run changes nothing on CAMT, so it checks the image the old way (--local-pull) or not at all.
  let pulledOnServer = false;
  if (!onServer && flag('from-registry')) {
    if (!flag('apply')) {
      if (flag('local-pull')) pullFromRegistry(target, want);
      else log(`dry run: CAMT would pull ${registryRef(want, value('from-registry'))} itself (add --local-pull to download and verify it here)`);
    } else if (!flag('local-pull')) {
      pulledOnServer = serverPull(target, want);
      if (!pulledOnServer) { log('falling back: download here, then upload through the VPN'); pullFromRegistry(target, want); }
    } else {
      pullFromRegistry(target, want);
    }
  }
  if (!flag('apply')) return log('dry run: add --apply to deploy');

  // an image running under a moving tag such as :latest would otherwise lose its name
  if (now.revision && now.ref.endsWith(':latest')) tagOnServer(now.imageId, now.repo, `rollback-${now.revision.slice(0, 7)}`);

  if (!onServer && !pulledOnServer) {
    if (!flag('from-registry')) build(target, want);
    await upload(target);
    if (revisionOf(serverImage(target)) !== want) throw new Stop('the upload finished but the server does not have the new image');
  }

  log('redeploying the stack ...');
  redeploy(target);
  await waitForSite(want);
  const previous = now.ref.endsWith(':latest') ? `rollback-${(now.revision || '').slice(0, 7)}` : now.ref.slice(now.repo.length + 1);
  log(`done. To go back: node scripts/deploy/camt-direct-deploy.cjs rollback --tag ${previous} --no-proxy --apply`);
}

async function rollback() {
  const now = running();
  const images = expect(request('GET', `${docker}/images/json`), [200], 'list images');
  const kept = images.flatMap((i) => (i.RepoTags || [])
    .filter((t) => t.startsWith(`${now.repo}:`) && t !== now.ref)
    .map((t) => ({ tag: t.slice(now.repo.length + 1), created: i.Created })));
  const tag = value('tag');
  log(`running on CAMT : ${short(now.revision)} (${now.ref})`);
  if (!tag) {
    if (!kept.length) return log('no other images on the server');
    for (const k of kept.sort((a, b) => b.created - a.created)) log(`  ${k.tag}  built ${new Date(k.created * 1000).toISOString().slice(0, 16)}Z`);
    return log('pick one with --tag, then add --apply');
  }
  if (!kept.some((k) => k.tag === tag)) throw new Stop(`no image tagged ${tag}`);
  const image = `${now.repo}:${tag}`;
  const revision = revisionOf(serverImage(image));
  log(`to restore      : ${short(revision)} (${image})`);
  if (!flag('apply')) return log('dry run: add --apply to roll back');

  redeploy(image); // tags stay where they are, so every version keeps meaning the same build
  await waitForSite(revision);
}

async function main() {
  if (flag('help')) return log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^#!.*\r?\n\/\*\*\r?\n/, '').replace(/^ \* ?/gm, ''));
  if (flag('build-only')) return deploy(); // needs no access to CAMT
  setup();
  readStack();
  if (argv[0] === 'rollback') return rollback();
  if (argv[0] && !argv[0].startsWith('--')) throw new Stop(`unknown command ${argv[0]}; see --help`);
  return deploy();
}

if (require.main === module) {
  main().catch((error) => {
    console.error('error:', error instanceof Stop ? error.message : error);
    process.exitCode = 1;
  });
}

module.exports = { withImage };
