<#
.SYNOPSIS
    PowerShell script for running NAPLAB Media Literacy analytics and export pipeline.
#>

[CmdletBinding()]
param (
    [ValidateSet("Full", "CsvOnly", "JsonOnly", "ChartsOnly", "RawLogs", "FieldTest", "QuizOnly", "AssessmentOnly", "TestDb", "Menu")]
    [string]$Action = "Menu",

    [string]$Target = "sep19",

    [string]$From,

    [string]$To,

    [ValidateSet("csv", "json")]
    [string]$Format = "csv"
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Resolve-Path (Join-Path $ScriptDir "..\..")
$AnalyticsScriptsDir = Join-Path $ScriptDir "scripts"

if (-not (Test-Path $AnalyticsScriptsDir)) {
    $AnalyticsScriptsDir = $ScriptDir
}

function Show-Banner {
    Write-Host ""
    Write-Host "========================================================================" -ForegroundColor Cyan
    Write-Host " [Analytics Pipeline Runner] NAPLAB Media Literacy" -ForegroundColor Yellow
    Write-Host " Media Literacy for Elderly Project (Including Pre/Post-Test Evaluation)" -ForegroundColor Green
    Write-Host "========================================================================" -ForegroundColor Cyan
    Write-Host " Project Root : $ProjectRoot" -ForegroundColor Gray
    Write-Host " Scripts Dir  : $AnalyticsScriptsDir" -ForegroundColor Gray
    Write-Host " Target Dir   : docs/analytics/reports-by-date/$Target" -ForegroundColor Gray
    Write-Host "------------------------------------------------------------------------" -ForegroundColor DarkGray
}

function Check-Prerequisites {
    Write-Host "Checking prerequisites..." -ForegroundColor Yellow
    
    # 1. Check Node.js
    try {
        $nodeVer = & node -v
        Write-Host "  [OK] Node.js     : $nodeVer" -ForegroundColor Green
    } catch {
        Write-Host "  [FAIL] Node.js not found. Please install Node.js v18+" -ForegroundColor Red
        return $false
    }

    # 2. Check Python
    try {
        $pyVer = & python --version
        Write-Host "  [OK] Python      : $pyVer" -ForegroundColor Green
    } catch {
        Write-Host "  [FAIL] Python not found. Please install Python 3.10+" -ForegroundColor Red
        return $false
    }

    # 3. Check node_modules
    $nodeModulesPath = Join-Path $ProjectRoot "node_modules"
    if (Test-Path $nodeModulesPath) {
        Write-Host "  [OK] node_modules: Dependencies installed ($nodeModulesPath)" -ForegroundColor Green
    } else {
        Write-Host "  [WARN] node_modules not found in project root" -ForegroundColor Yellow
        Write-Host "         Please run 'npm install' inside projects/media-literacy" -ForegroundColor Gray
    }

    # 4. Check .env or .env.local
    $envPath = Join-Path $ProjectRoot ".env"
    $envLocalPath = Join-Path $ProjectRoot ".env.local"
    if (Test-Path $envPath) {
        Write-Host "  [OK] .env        : Database configuration found ($envPath)" -ForegroundColor Green
    } elseif (Test-Path $envLocalPath) {
        Write-Host "  [OK] .env.local  : Database configuration found ($envLocalPath)" -ForegroundColor Green
    } else {
        Write-Host "  [WARN] Neither .env nor .env.local found in project root" -ForegroundColor Yellow
        Write-Host "         Please ensure DATABASE_URL is set in your environment variables or .env file." -ForegroundColor Gray
    }

    return $true
}

function Run-FullPipeline {
    param([string]$Folder)
    Write-Host "`n>> Starting Full Analytics Pipeline for: $Folder" -ForegroundColor Cyan
    
    Write-Host "`n[Step 1/4] Exporting aggregated JSON summary..." -ForegroundColor Yellow
    $exportAllScript = Join-Path $AnalyticsScriptsDir "export\export_all_analytics.cjs"
    & node $exportAllScript $Folder
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Failed to run export_all_analytics.cjs" -ForegroundColor Red
        return
    }

    Write-Host "`n[Step 2/4] Exporting domain CSV files (8 files with UTF-8 BOM)..." -ForegroundColor Yellow
    $exportCsvScript = Join-Path $AnalyticsScriptsDir "export\export_domain_csvs.cjs"
    & node $exportCsvScript $Folder
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] Failed to run export_domain_csvs.cjs" -ForegroundColor Red
        return
    }

    Write-Host "`n[Step 3/4] Exporting Pre-test & Post-test evaluation data..." -ForegroundColor Yellow
    $exportQuizScript = Join-Path $AnalyticsScriptsDir "export\export_quiz_analytics.cjs"
    & node $exportQuizScript $Folder

    Write-Host "`n[Step 4/4] Generating summary charts (Unique Users & Quiz Charts)..." -ForegroundColor Yellow
    $chartScript = Join-Path $AnalyticsScriptsDir "charts\generate_unique_user_charts.py"
    & python $chartScript $Folder
    $quizChartScript = Join-Path $AnalyticsScriptsDir "charts\generate_quiz_charts.py"
    & python $quizChartScript $Folder

    Write-Host "`n[SUCCESS] Completed! Output files saved to: docs/analytics/reports-by-date/$Folder" -ForegroundColor Green
}

function Run-ExportCsvs {
    param([string]$Folder)
    Write-Host "`n>> Exporting Domain CSVs for: $Folder" -ForegroundColor Cyan
    $exportCsvScript = Join-Path $AnalyticsScriptsDir "export\export_domain_csvs.cjs"
    & node $exportCsvScript $Folder
}

function Run-ExportJson {
    param([string]$Folder)
    Write-Host "`n>> Exporting JSON summary for: $Folder" -ForegroundColor Cyan
    $exportAllScript = Join-Path $AnalyticsScriptsDir "export\export_all_analytics.cjs"
    & node $exportAllScript $Folder
}

function Run-ExportQuiz {
    param([string]$Folder)
    Write-Host "`n>> Exporting Pre-test & Post-test evaluation for: $Folder" -ForegroundColor Cyan
    $exportQuizScript = Join-Path $AnalyticsScriptsDir "export\export_quiz_analytics.cjs"
    & node $exportQuizScript $Folder
    
    Write-Host "`n>> Generating Quiz Charts..." -ForegroundColor Yellow
    $quizChartScript = Join-Path $AnalyticsScriptsDir "charts\generate_quiz_charts.py"
    & python $quizChartScript $Folder
}

function Run-ExportAssessment {
    param(
        [string]$Folder,
        [string]$FromDate,
        [string]$ToDate,
        [string]$OutputFormat
    )

    if ($Folder -notmatch '^[A-Za-z0-9._-]+$') {
        throw "Target folder must contain only letters, numbers, dots, underscores, or hyphens."
    }

    $assessmentScript = Join-Path $ProjectRoot "scripts\export\export-self-assessment.cjs"
    $targetDir = Join-Path $ScriptDir "reports-by-date\$Folder"
    New-Item -ItemType Directory -Path $targetDir -Force | Out-Null

    $commonArgs = @("--format=$OutputFormat")
    if ($FromDate) { $commonArgs += "--from=$FromDate" }
    if ($ToDate) { $commonArgs += "--to=$ToDate" }

    $exports = @(
        @{ Shape = "wide"; File = "self_assessment_pre_post_wide.$OutputFormat" },
        @{ Shape = "long"; File = "self_assessment_pre_post_long.$OutputFormat" },
        @{ Shape = "items"; File = "self_assessment_items.$OutputFormat" }
    )

    Push-Location $ProjectRoot
    try {
        foreach ($export in $exports) {
            $outputPath = Join-Path $targetDir $export.File
            Write-Host "`n>> Exporting self-assessment $($export.Shape) data to: $outputPath" -ForegroundColor Cyan
            & node $assessmentScript "--shape=$($export.Shape)" "--out=$outputPath" $commonArgs
            if ($LASTEXITCODE -ne 0) {
                throw "export-self-assessment.cjs failed for shape '$($export.Shape)'"
            }
        }
    } finally {
        Pop-Location
    }
}

function Run-Charts {
    param([string]$Folder)
    Write-Host "`n>> Generating PNG charts for: $Folder" -ForegroundColor Cyan
    $chartScript = Join-Path $AnalyticsScriptsDir "charts\generate_unique_user_charts.py"
    & python $chartScript $Folder
    $quizChartScript = Join-Path $AnalyticsScriptsDir "charts\generate_quiz_charts.py"
    & python $quizChartScript $Folder
}

function Run-RawLogs {
    param([string]$Folder)
    Write-Host "`n>> Exporting raw action_logs to: docs/analytics/reports-by-date/$Folder" -ForegroundColor Cyan
    $rawLogScript = Join-Path $AnalyticsScriptsDir "export\export_raw_logs.cjs"
    & node $rawLogScript $Folder
}

function Run-FieldTest {
    param([string]$Folder)
    Write-Host "`n>> Running Field Test Analytics Pipeline for: $Folder" -ForegroundColor Cyan
    
    Write-Host "`n[Step 1/2] Fetching raw action logs..." -ForegroundColor Yellow
    $rawLogScript = Join-Path $AnalyticsScriptsDir "export\export_raw_logs.cjs"
    & node $rawLogScript $Folder

    Write-Host "`n[Step 2/2] Generating field charts..." -ForegroundColor Yellow
    $fieldScript = Join-Path $AnalyticsScriptsDir "charts\generate_field_analytics.py"
    & python $fieldScript $Folder
}

function Test-DatabaseConnection {
    Write-Host "`n>> Testing database / HTTPS analytics connection..." -ForegroundColor Yellow
    $code = @"
const { loadProjectEnv, shouldUseHttpExport, fetchAnalyticsExport } = require('./docs/analytics/scripts/lib/http_export_client.cjs');
loadProjectEnv();
const { Pool } = require('pg');
async function check() {
  if (shouldUseHttpExport(process.argv)) {
    try {
      const data = await fetchAnalyticsExport({ dataset: 'sessions', format: 'json' });
      console.log('[OK] Connected via HTTPS /api/analytics/export!');
      console.log('     Base URL      :', process.env.ANALYTICS_BASE_URL);
      console.log('     Total Sessions:', data.count);
      return;
    } catch (err) {
      console.error('[FAIL] HTTPS export check failed:', err.message);
      process.exit(1);
    }
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  try {
    const sRes = await pool.query('SELECT NOW() as current_time, count(*) as count from public.sessions');
    console.log('[OK] Connected to database successfully!');
    console.log('     DB Time             :', sRes.rows[0].current_time);
    console.log('     Total Sessions      :', sRes.rows[0].count);

    const qRes = await pool.query(\`
      SELECT 
        (SELECT count(*) FROM public.quiz_attempts WHERE test_type = 'pretest') as pre_count,
        (SELECT count(*) FROM public.quiz_attempts WHERE test_type = 'posttest') as post_count,
        (SELECT count(*) FROM public.quiz_questions) as total_questions
    \`);
    console.log('     Total Quiz Questions:', qRes.rows[0].total_questions);
    console.log('     Pre-test Attempts   :', qRes.rows[0].pre_count);
    console.log('     Post-test Attempts  :', qRes.rows[0].post_count);
  } catch (err) {
    console.error('[FAIL] Query failed:', err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}
check();
"@
    Push-Location $ProjectRoot
    try {
        & node -e $code
    } finally {
        Pop-Location
    }
}

# ----------------- Execution Handler -----------------
Show-Banner

$envOk = Check-Prerequisites
if (-not $envOk) {
    Write-Host "`n[FAIL] Environment check failed. Please resolve the above issues." -ForegroundColor Red
    exit 1
}

if ($Action -eq "Menu") {
    do {
        Write-Host "`nSelect an action:" -ForegroundColor Cyan
        Write-Host " [1] Run Full Pipeline (JSON + Domain CSVs + Quiz Evaluation + Charts)" -ForegroundColor White
        Write-Host " [2] Export Domain CSVs (8 files for Excel)" -ForegroundColor White
        Write-Host " [3] Export JSON Summary (unique_users_data.json)" -ForegroundColor White
        Write-Host " [4] Export Research Self-assessment Pre/Post Results" -ForegroundColor Green
        Write-Host " [5] Export Legacy Quiz Pre/Post Evaluation (CSV + JSON + Charts)" -ForegroundColor Green
        Write-Host " [6] Generate PNG Visual Charts (Unique Users & Quiz)" -ForegroundColor White
        Write-Host " [7] Export Raw Action Logs (action_logs.csv)" -ForegroundColor White
        Write-Host " [8] Run Field Test Analysis" -ForegroundColor White
        Write-Host " [9] Test Database Connection" -ForegroundColor White
        Write-Host " [0] Exit" -ForegroundColor DarkGray
        
        $choice = Read-Host "`nEnter option (0-9)"
        
        switch ($choice) {
            "1" { 
                $folder = Read-Host "Enter target folder name in docs/analytics/reports-by-date [Default: $Target]"
                if (-not $folder) { $folder = $Target }
                Run-FullPipeline -Folder $folder 
            }
            "2" { 
                $folder = Read-Host "Enter target folder name in docs/analytics/reports-by-date [Default: $Target]"
                if (-not $folder) { $folder = $Target }
                Run-ExportCsvs -Folder $folder 
            }
            "3" { 
                $folder = Read-Host "Enter target folder name in docs/analytics/reports-by-date [Default: $Target]"
                if (-not $folder) { $folder = $Target }
                Run-ExportJson -Folder $folder 
            }
            "4" { 
                $folder = Read-Host "Enter target folder name in docs/analytics/reports-by-date [Default: $Target]"
                if (-not $folder) { $folder = $Target }
                $fromDate = Read-Host "From date (optional, YYYY-MM-DD)"
                $toDate = Read-Host "To date (optional, YYYY-MM-DD)"
                Run-ExportAssessment -Folder $folder -FromDate $fromDate -ToDate $toDate -OutputFormat $Format
            }
            "5" { 
                $folder = Read-Host "Enter target folder name in docs/analytics/reports-by-date [Default: $Target]"
                if (-not $folder) { $folder = $Target }
                Run-ExportQuiz -Folder $folder
            }
            "6" { 
                $folder = Read-Host "Enter target folder name in docs/analytics/reports-by-date [Default: $Target]"
                if (-not $folder) { $folder = $Target }
                Run-Charts -Folder $folder
            }
            "7" { 
                $folder = Read-Host "Enter target folder name in docs/analytics/reports-by-date [Default: $Target]"
                if (-not $folder) { $folder = $Target }
                Run-RawLogs -Folder $folder
            }
            "8" {
                $folder = Read-Host "Enter target folder name in docs/analytics/reports-by-date [Default: aug19]"
                if (-not $folder) { $folder = "aug19" }
                Run-FieldTest -Folder $folder 
            }
            "9" { Test-DatabaseConnection }
            "0" { Write-Host "Exiting." -ForegroundColor Yellow; break }
            default { Write-Host "Invalid option. Please try again." -ForegroundColor Yellow }
        }
    } while ($choice -ne "0")
} else {
    switch ($Action) {
        "Full" { Run-FullPipeline -Folder $Target }
        "CsvOnly" { Run-ExportCsvs -Folder $Target }
        "JsonOnly" { Run-ExportJson -Folder $Target }
        "QuizOnly" { Run-ExportQuiz -Folder $Target }
        "AssessmentOnly" { Run-ExportAssessment -Folder $Target -FromDate $From -ToDate $To -OutputFormat $Format }
        "ChartsOnly" { Run-Charts -Folder $Target }
        "RawLogs" { Run-RawLogs -Folder $Target }
        "FieldTest" { Run-FieldTest -Folder $Target }
        "TestDb" { Test-DatabaseConnection }
    }
}
