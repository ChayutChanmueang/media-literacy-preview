#!/usr/bin/env python3
"""วิเคราะห์ pre/post แบบจับคู่จาก self_assessment รายคน (Wilcoxon, Cohen's dz, bootstrap CI, รายข้อ+Holm,
ตามกลุ่ม, ผู้ออกกลางคัน, straight-line)

ใช้: python paired_self_assessment.py <โฟลเดอร์ข้อมูล> [--cohort-exclude CODE] [--from ISO] [--item-set sa-v4] [--track elderly_research_v1]
โฟลเดอร์ข้อมูลต้องมี wide.csv, items.csv (จาก scripts/export/export-self-assessment.cjs) และ sessions.json
(จาก scripts/export/export_sessions_cohort.cjs) ข้อมูลรายคนต้องเก็บนอก repo เขียน items_paired.csv ลงโฟลเดอร์นั้น
"""
import argparse, os
ap = argparse.ArgumentParser()
ap.add_argument("datadir")
ap.add_argument("--cohort-exclude", default="zz-test-20261209")
ap.add_argument("--from", dest="start", default="2026-12-09T04:00:00Z", help="ตัด submission ก่อนเวลานี้ (เริ่มกิจกรรม)")
ap.add_argument("--item-set", choices=["sa-v2", "sa-v3", "sa-v4"], default="sa-v2",
                help="ชุดก่อนเรียนที่จะวิเคราะห์ (ชุดหลังเรียนคือชื่อเดียวกัน + -post): sa-v2 = 5 ระดับ, sa-v3 และ sa-v4 = 3 ตัวเลือก (5/3/1) วิเคราะห์ทีละชุด ไม่รวมสเกล")
ap.add_argument("--track", choices=["research", "elderly_research_v1"],
                help="สายวิจัย (คอลัมน์ research_track ใน wide.csv); ไม่ใส่ = sa-v4 ใช้ elderly_research_v1 ชุดอื่นใช้ research")
args = ap.parse_args()
track = args.track or ("elderly_research_v1" if args.item_set == "sa-v4" else "research")
SHARED, TOTAL = (9, 13) if args.item_set == "sa-v4" else (13, 17)  # จำนวนข้อก่อนเรียน, หลังเรียน
PREFIX = args.item_set.replace("sa-v", "sa") + "-"  # sa-v3 → sa3-
os.chdir(args.datadir)
import pandas as pd, numpy as np, json, sys
from scipy import stats
sys.stdout.reconfigure(encoding='utf-8')
rng=np.random.default_rng(20261209)
w=pd.read_csv('wide.csv'); s=pd.DataFrame(json.load(open('sessions.json',encoding='utf-8')))
items=pd.read_csv('items.csv')
m=w.merge(s[['id','cohort_code']],left_on='session_id',right_on='id',how='left')
m=m[m.cohort_code.fillna('')!=args.cohort_exclude].copy()
if 'research_track' in m:  # wide.csv ที่ export ก่อน US-CF-63 ไม่มีคอลัมน์นี้ (มีแต่สาย research)
    other=m.research_track.fillna('')!=track; print('track',track,'| excluded (other track):',other.sum()); m=m[~other].copy()
elif track!='research': sys.exit('wide.csv ไม่มีคอลัมน์ research_track: export ใหม่ด้วย scripts/export/export-self-assessment.cjs')
m['t_pre']=pd.to_datetime(m.pre_submitted_at)
early=m[m.t_pre<pd.Timestamp(args.start)]
print('excluded before --from:',len(early),early[['pre_submitted_at','post_submitted_at','cohort_code']].to_dict('records'))
m=m[~m.index.isin(early.index)]
# เก็บเฉพาะคนที่ทุก phase ที่ทำใช้ชุดที่เลือก (ก่อนเรียน sa-v2 + หลังเรียน sa-v3-post จะถูกตัดออก)
ok=m.pre_item_set.isna()|(m.pre_item_set==args.item_set)
ok&=m.post_item_set.isna()|m.post_item_set.isin([args.item_set,args.item_set+'-post'])
print('item set',args.item_set,'| excluded (other set):',(~ok).sum())
m=m[ok].copy()
C=[f'{PREFIX}{i:02d}' for i in range(1,SHARED+1)]
pre=m[['pre_'+c for c in C]].astype(float); post=m[['post_'+c for c in C]].astype(float)
m['pre_mean']=pre.mean(axis=1); m['post_mean']=post.mean(axis=1)
P=m[m.has_pair==True].copy(); n=len(P)
print('pre',m.pre_total.notna().sum(),'post',m.post_total.notna().sum(),'pairs',n)
a=P['pre_mean'].values; b=P['post_mean'].values; d=b-a
print('mean pre %.3f post %.3f delta %.3f sd_d %.3f'%(a.mean(),b.mean(),d.mean(),d.std(ddof=1)))
dz=d.mean()/d.std(ddof=1); print('dz %.2f'%dz)
bs=[rng.choice(d,n).mean() for _ in range(10000)]; print('bootstrap 95%% CI delta [%.3f, %.3f]'%tuple(np.percentile(bs,[2.5,97.5])))
bz=[(lambda x:x.mean()/x.std(ddof=1))(rng.choice(d,n)) for _ in range(10000)]; print('dz CI [%.2f, %.2f]'%tuple(np.percentile(bz,[2.5,97.5])))
w_=stats.wilcoxon(d[d!=0],zero_method='wilcox',alternative='two-sided'); print('Wilcoxon (drop zeros) n=%d W=%.1f p=%.2e'%((d!=0).sum(),w_.statistic,w_.pvalue))
w2=stats.wilcoxon(d,zero_method='pratt'); print('Wilcoxon pratt p=%.2e'%w2.pvalue)
up,same,down=(d>0).sum(),(d==0).sum(),(d<0).sum(); print('up/same/down',up,same,down,'sign p=%.2e'%stats.binomtest(up,up+down,0.5).pvalue)
# change magnitude
bins=[-9,-1e-9,1e-9,0.25,0.5,1,9]; lab=['worse','same','+0.01-0.25','+0.26-0.50','+0.51-1.00','>+1.00']
print(pd.cut(d,bins=bins,labels=lab).value_counts().reindex(lab).to_dict())
ceil=(a>=4.999); print('pre all-5 (no room):',ceil.sum(),'| room>0:',(~ceil).sum(),'improved among room:',(d[~ceil]>0).sum(),'= %.0f%%'%(100*(d[~ceil]>0).mean()))
print('same among ceiling:',(d[ceil]==0).sum(),'/',ceil.sum())
print('delta among room: mean %.3f dz %.2f'%(d[~ceil].mean(),d[~ceil].mean()/d[~ceil].std(ddof=1)))
rho=stats.spearmanr(a,d); print('spearman pre vs delta rho %.2f p=%.1e'%(rho.statistic,rho.pvalue))
# items
rows=[]
for c in C:
    x=P['pre_'+c].astype(float).values; y=P['post_'+c].astype(float).values; dd=y-x
    try: p=stats.wilcoxon(dd[dd!=0]).pvalue if (dd!=0).any() else 1.0
    except ValueError: p=1.0
    rows.append(dict(item=c,pre=x.mean(),post=y.mean(),delta=dd.mean(),dz=dd.mean()/dd.std(ddof=1) if dd.std(ddof=1)>0 else np.nan,up=(dd>0).sum(),same=(dd==0).sum(),down=(dd<0).sum(),p=p))
R=pd.DataFrame(rows); o=np.argsort(R.p.values); adj=np.empty(len(R)); run=0
for rank,i in enumerate(o): run=max(run,(len(R)-rank)*R.p.values[i]); adj[i]=min(1,run)
R['p_holm']=adj; R=R.merge(items[items.item_set==args.item_set][['item_id','text']].rename(columns={'item_id':'item'}),on='item',how='left')
pd.set_option('display.width',250); pd.set_option('display.max_colwidth',40)
print(R.drop(columns='text').round(3).to_string(index=False)); R.to_csv('items_paired.csv',index=False,encoding='utf-8-sig')
# groups
def grp(col):
    out=[]
    for g,df in P.groupby(P[col].fillna('(ไม่ระบุ)')):
        dd=df.post_mean-df.pre_mean
        out.append(dict(group=g,n=len(df),pre=df.pre_mean.mean(),post=df.post_mean.mean(),delta=dd.mean(),up=(dd>0).sum(),same=(dd==0).sum(),down=(dd<0).sum()))
    return pd.DataFrame(out)
for col in['age_range','selected_district']:
    print('\n',col); g=grp(col); print(g.round(3).to_string(index=False))
# attrition
po=m[(m.has_pair!=True)]; print('\npre-only n',len(po),'pre_mean %.3f vs paired %.3f'%(po.pre_mean.mean(),P.pre_mean.mean()),'Mann-Whitney p=%.3f'%stats.mannwhitneyu(po.pre_mean,P.pre_mean).pvalue)
print('pre-only age:',po.age_range.value_counts().to_dict(),'| paired age:',P.age_range.value_counts().to_dict())
# straightlining & durations
sl=lambda df,p:(df[[p+c for c in C]].nunique(axis=1)==1)
print('straight-line pre',sl(P,'pre_').sum(),'post',sl(P,'post_').sum(),'| both',(sl(P,'pre_')&sl(P,'post_')).sum())
print('duration sec pre median %.0f post median %.0f; post <30s: %d, pre <30s: %d'%(P.pre_duration_sec.median(),P.post_duration_sec.median(),(P.post_duration_sec<30).sum(),(P.pre_duration_sec<30).sum()))
# sensitivity: excluding straightliners in post and ceiling
nsl=~(sl(P,'pre_')|sl(P,'post_')); dd=(P.post_mean-P.pre_mean)[nsl]
print('excluding any straight-liner: n=%d delta %.3f dz %.2f wilcoxon p=%.1e up/same/down %d/%d/%d'%(nsl.sum(),dd.mean(),dd.mean()/dd.std(ddof=1),stats.wilcoxon(dd[dd!=0]).pvalue,(dd>0).sum(),(dd==0).sum(),(dd<0).sum()))
# lesson items
for c in [f'{PREFIX}{i}' for i in range(SHARED+1,TOTAL+1)]: 
    v=m['post_'+c].dropna().astype(float); print(c,len(v),round(v.mean(),3),round(v.std(),3),('ใช่' if args.item_set!='sa-v2' else '4-5')+': %.0f%%'%(100*(v>=4).mean()))
json.dump(dict(n=int(n)),open('done.json','w'))
