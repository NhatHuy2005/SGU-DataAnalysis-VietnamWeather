"use client";

import { useEffect, useMemo, useState } from "react";

type Weather = { province:string; region:string; date:string; avg:number; max:number; min:number; rain:number; humidity:number; wind:number; windDir:string; cloud:number; pressure:number };
type Metric = "avg"|"max"|"min"|"rain"|"humidity"|"wind"|"cloud"|"pressure";
const metricInfo:Record<Metric,{label:string;unit:string;color:string}> = {
  avg:{label:"Nhiệt độ TB ước tính",unit:"°C",color:"#ef765f"}, max:{label:"Nhiệt độ cao nhất",unit:"°C",color:"#f2a65a"},
  min:{label:"Nhiệt độ thấp nhất",unit:"°C",color:"#6bb9ba"}, rain:{label:"Lượng mưa",unit:"mm",color:"#5d9cec"},
  humidity:{label:"Độ ẩm",unit:"%",color:"#9578df"},wind:{label:"Tốc độ gió",unit:"km/h",color:"#55a987"},
  cloud:{label:"Độ che phủ mây",unit:"%",color:"#4a9ca6"},pressure:{label:"Áp suất",unit:"hPa",color:"#e5a73b"},
};
const fmt=(n:number,d=1)=>new Intl.NumberFormat("vi-VN",{maximumFractionDigits:d}).format(n);
const avg=(a:number[])=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
const grouped=(data:Weather[],key:(r:Weather)=>string)=>{
  const m=new Map<string,Weather[]>(); for(const row of data){const k=key(row),bucket=m.get(k);if(bucket)bucket.push(row);else m.set(k,[row]);} return m;
};
const triggerDownload=(content:string,filename:string,mime:string)=>{
  const blob=new Blob([content],{type:mime}),url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url; a.download=filename; a.click(); URL.revokeObjectURL(url);
};

function LineChart({data,color,unit}:{data:{label:string;value:number}[];color:string;unit:string}){
  if(!data.length)return <div className="empty">Không có dữ liệu trong khoảng ngày này.</div>;
  const vals=data.map(x=>x.value), min=Math.min(...vals), max=Math.max(...vals), span=max-min||1;
  const points=data.map((x,i)=>`${40+i*720/Math.max(1,data.length-1)},${176-(x.value-min)/span*145}`).join(" ");
  return <div className="chart-wrap"><svg viewBox="0 0 800 220" className="line-chart" role="img" aria-label="Biểu đồ theo thời gian">
    {[0,1,2,3].map(i=><g key={i}><line x1="40" x2="770" y1={31+i*48} y2={31+i*48} stroke="#e9e9e5"/><text x="4" y={35+i*48} className="axis-label">{fmt(max-(max-min)*i/3)}{unit}</text></g>)}
    <polyline points={points} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>
    <text x="40" y="207" className="axis-label">{data[0].label}</text><text x="770" y="207" textAnchor="end" className="axis-label">{data.at(-1)?.label}</text>
  </svg></div>;
}

function solve(matrix:number[][],vector:number[]){
  const a=matrix.map((row,i)=>[...row,vector[i]]),n=vector.length;
  for(let i=0;i<n;i++){let pivot=i;for(let r=i+1;r<n;r++)if(Math.abs(a[r][i])>Math.abs(a[pivot][i]))pivot=r;
    [a[i],a[pivot]]=[a[pivot],a[i]];const div=a[i][i]||1e-9;for(let j=i;j<=n;j++)a[i][j]/=div;
    for(let r=0;r<n;r++)if(r!==i){const f=a[r][i];for(let j=i;j<=n;j++)a[r][j]-=f*a[i][j];}}
  return a.map(row=>row[n]);
}

const shiftDay=(date:string,days:number)=>new Date(Date.parse(`${date}T00:00:00Z`)+days*86400000).toISOString().slice(0,10);
const monthTrig=(date:string)=>{const m=Number(date.slice(5,7));return [Math.sin(2*Math.PI*m/12),Math.cos(2*Math.PI*m/12)];};

function featuresAt(date:string,byDate:Map<string,number>){
  const prev=[1,2,3,4,5,6,7].map(n=>byDate.get(shiftDay(date,-n)));
  if(prev.some(v=>v===undefined))return null;
  const v=prev as number[], [msin,mcos]=monthTrig(date);
  return [v[0],v[1],v[6],avg(v),msin,mcos];
}

function fitStandardizedRidge(xs:number[][],ys:number[],alpha:number){
  const d=xs[0].length, n=xs.length;
  const means=Array.from({length:d},(_,j)=>xs.reduce((s,x)=>s+x[j],0)/n);
  const stds=Array.from({length:d},(_,j)=>{const m=means[j];return Math.sqrt(xs.reduce((s,x)=>s+(x[j]-m)**2,0)/n)||1;});
  const p=d+1, A=Array.from({length:p},()=>Array(p).fill(0)), b=Array(p).fill(0);
  for(let i=0;i<n;i++){
    const z=[1,...xs[i].map((v,j)=>(v-means[j])/stds[j])];
    for(let j=0;j<p;j++){b[j]+=z[j]*ys[i];for(let k=0;k<p;k++)A[j][k]+=z[j]*z[k];}
  }
  for(let j=1;j<p;j++)A[j][j]+=alpha;
  const coef=solve(A,b);
  return (x:number[])=>coef[0]+x.reduce((s,v,j)=>s+coef[j+1]*(v-means[j])/stds[j],0);
}

const calcR2=(actual:number[],pred:number[])=>{
  if(actual.length<2)return 0;
  const m=avg(actual), ssTot=actual.reduce((s,y)=>s+(y-m)**2,0);
  if(!ssTot)return 0;
  const ssRes=actual.reduce((s,y,i)=>s+(y-pred[i])**2,0);
  return 1-ssRes/ssTot;
};

function forecastScores(rows:Weather[],trainRatio=0.8,alpha=1.0){
  const names=["Naive (t-1)","Moving average (7 ngày)","ARIMA(1,0,0)","Ridge"] as const;
  const scores=new Map<string,{actual:number[];pred:number[];r2s:number[]}>();
  for(const name of names)scores.set(name,{actual:[],pred:[],r2s:[]});
  for(const [,series] of grouped(rows,r=>r.province)){
    const ordered=series.sort((a,b)=>a.date.localeCompare(b.date));
    const byDate=new Map(ordered.map(r=>[r.date,r.avg]));
    const sup=ordered.map(r=>({row:r,x:featuresAt(r.date,byDate)})).filter(p=>p.x!==null) as {row:Weather;x:number[]}[];
    if(sup.length<25)continue;
    const cut=Math.floor(sup.length*trainRatio), train=sup.slice(0,cut), test=sup.slice(cut);
    if(train.length<20||!test.length)continue;
    const trainX=train.map(p=>p.x), trainY=train.map(p=>p.row.avg);
    const predictRidge=fitStandardizedRidge(trainX,trainY,alpha);
    const mx=avg(trainX.map(x=>x[0])),my=avg(trainY),den=trainX.reduce((s,x)=>s+(x[0]-mx)**2,0)||1;
    const arSlope=trainX.reduce((s,x,i)=>s+(x[0]-mx)*(trainY[i]-my),0)/den, arIntercept=my-arSlope*mx;
    const locActual=test.map(p=>p.row.avg);
    const locPreds:Record<typeof names[number],number[]>={
      "Naive (t-1)":test.map(p=>p.x[0]),
      "Moving average (7 ngày)":test.map(p=>p.x[3]),
      "ARIMA(1,0,0)":test.map(p=>arIntercept+arSlope*p.x[0]),
      "Ridge":test.map(p=>predictRidge(p.x)),
    };
    for(const name of names){
      const bucket=scores.get(name)!;
      bucket.actual.push(...locActual);
      bucket.pred.push(...locPreds[name]);
      bucket.r2s.push(calcR2(locActual,locPreds[name]));
    }
  }
  return [...scores].map(([model,v])=>({
    model,
    mae:avg(v.actual.map((x,i)=>Math.abs(x-v.pred[i]))),
    rmse:Math.sqrt(avg(v.actual.map((x,i)=>(x-v.pred[i])**2))),
    r2:avg(v.r2s),
    n:v.actual.length,
  })).sort((a,b)=>a.mae-b.mae);
}

function kmeans(rows:Weather[],k=4){
  const provinces=[...grouped(rows,r=>r.province)].map(([name,rs])=>({name,region:rs[0].region,avg:avg(rs.map(r=>r.avg)),rain:avg(rs.map(r=>r.rain)),humidity:avg(rs.map(r=>r.humidity)),wind:avg(rs.map(r=>r.wind)),cloud:avg(rs.map(r=>r.cloud)),pressure:avg(rs.map(r=>r.pressure))})).sort((a,b)=>a.name.localeCompare(b.name));
  if(!provinces.length)return {members:[],silhouette:0,k:0};
  k=Math.min(Math.max(2,k),Math.max(2,provinces.length-1));
  const cols=["avg","rain","humidity","wind","cloud","pressure"] as const,means=cols.map(c=>avg(provinces.map(p=>p[c]))),stds=cols.map((c,j)=>Math.sqrt(avg(provinces.map(p=>(p[c]-means[j])**2))||1));
  const x=provinces.map(p=>cols.map((c,j)=>(p[c]-means[j])/stds[j]));
  let centers=Array.from({length:k},(_,i)=>[...x[Math.floor(i*x.length/k)]]),labels=Array(x.length).fill(0);
  for(let t=0;t<40;t++){
    for(let i=0;i<x.length;i++){
      const dists=centers.map(c=>c.reduce((s,v,j)=>s+(v-x[i][j])**2,0));
      labels[i]=dists.indexOf(Math.min(...dists));
    }
    centers=centers.map((c,cluster)=>{const pts=x.filter((_,i)=>labels[i]===cluster);return pts.length?c.map((_,j)=>avg(pts.map(p=>p[j]))):c;});
  }
  const members=provinces.map((p,i)=>({...p,cluster:labels[i]+1}));
  const distances=(i:number,j:number)=>Math.sqrt(x[i].reduce((s,v,d)=>s+(v-x[j][d])**2,0));
  const clusterIds=Array.from({length:k},(_,i)=>i+1);
  const silhouettes=members.map((p,i)=>{
    const own=members.map((q,j)=>j!==i&&q.cluster===p.cluster?distances(i,j):NaN).filter(Number.isFinite);
    if(!own.length)return 0;
    const a=avg(own), other=clusterIds.filter(c=>c!==p.cluster).map(c=>avg(members.map((q,j)=>q.cluster===c?distances(i,j):NaN).filter(Number.isFinite))).filter(v=>v>0), b=Math.min(...other);
    return Number.isFinite(b)?(b-a)/Math.max(a,b):0;
  });
  return {members,silhouette:avg(silhouettes),k};
}

export default function Home(){
  const [all,setAll]=useState<Weather[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const [tab,setTab]=useState("Tổng quan"),[region,setRegion]=useState("Tất cả vùng"),[province,setProvince]=useState("Tất cả tỉnh/thành");
  const [metric,setMetric]=useState<Metric>("avg"),[from,setFrom]=useState(""),[to,setTo]=useState("");
  const [kClusters,setKClusters]=useState(4),[ridgeAlpha,setRidgeAlpha]=useState(1),[trainRatio,setTrainRatio]=useState(0.8);
  const [reproNote,setReproNote]=useState("");

  useEffect(()=>{fetch("/api/weather").then(async r=>{if(!r.ok)throw new Error("Không tải được dữ liệu thời tiết.");return r.json();}).then((d:Weather[])=>{setAll(d);const dates=d.map(x=>x.date).sort();setFrom(dates[0]||"");setTo(dates.at(-1)||"");}).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);

  const regions=useMemo(()=>[...new Set(all.map(r=>r.region))].sort(),[all]);
  const dateExtent=useMemo(()=>all.map(r=>r.date).sort(),[all]);
  const provinces=useMemo(()=>[...new Set(all.filter(r=>region==="Tất cả vùng"||r.region===region).map(r=>r.province))].sort(),[all,region]);
  const filtered=useMemo(()=>all.filter(r=>(region==="Tất cả vùng"||r.region===region)&&(province==="Tất cả tỉnh/thành"||r.province===province)&&(!from||r.date>=from)&&(!to||r.date<=to)),[all,region,province,from,to]);
  const days=useMemo(()=>[...grouped(filtered,r=>r.date)].sort(([a],[b])=>a.localeCompare(b)).map(([date,rs])=>({label:date.slice(5),value:avg(rs.map(r=>r[metric]))})),[filtered,metric]);
  const byProvince=useMemo(()=>[...grouped(filtered,r=>r.province)].map(([name,rs])=>({name,value:avg(rs.map(r=>r[metric]))})).sort((a,b)=>b.value-a.value),[filtered,metric]);
  const clusterData=useMemo(()=>all.filter(r=>(region==="Tất cả vùng"||r.region===region)&&(!from||r.date>=from)&&(!to||r.date<=to)),[all,region,from,to]);
  const clusterResult=useMemo(()=>kmeans(clusterData,kClusters),[clusterData,kClusters]);
  const clusters=clusterResult.members;
  const scores=useMemo(()=>forecastScores(all,trainRatio,ridgeAlpha),[all,trainRatio,ridgeAlpha]);
  const provinceRows=useMemo(()=>all.filter(r=>r.province===province).sort((a,b)=>a.date.localeCompare(b.date)),[all,province]);

  const forecast=useMemo(()=>{
    if(province==="Tất cả tỉnh/thành"||provinceRows.length<25)return null;
    const byDate=new Map(provinceRows.map(r=>[r.date,r.avg]));
    const sup=provinceRows.map(r=>({row:r,x:featuresAt(r.date,byDate)})).filter(p=>p.x!==null) as {row:Weather;x:number[]}[];
    if(sup.length<20)return null;
    const predictRidge=fitStandardizedRidge(sup.map(p=>p.x),sup.map(p=>p.row.avg),ridgeAlpha);
    const lastDate=provinceRows.at(-1)!.date, nextDate=shiftDay(lastDate,1);
    const nextX=featuresAt(nextDate,byDate);
    if(!nextX)return null;
    return {
      date:new Date(`${nextDate}T00:00:00`).toLocaleDateString("vi-VN"),
      naive:nextX[0],
      ma7:nextX[3],
      ridge:predictRidge(nextX),
    };
  },[province,provinceRows,ridgeAlpha]);

  const resetDefaults=()=>{
    setRegion("Tất cả vùng");
    setProvince("Tất cả tỉnh/thành");
    setMetric("avg");
    setFrom(dateExtent[0]||"");
    setTo(dateExtent.at(-1)||"");
    setKClusters(4);
    setRidgeAlpha(1);
    setTrainRatio(0.8);
    setReproNote(`Đã tái lập cấu hình chuẩn lúc ${new Date().toLocaleTimeString("vi-VN")} (40 địa danh · 80/20 · k=4 · Ridge α=1).`);
  };

  const downloadFiltered=()=>{
    const head="province,region_derived,date,avg_temp_derived,max,min,wind,wind_d,rain,humidi,cloud,pressure";
    const body=filtered.map(r=>[r.province,r.region,r.date,r.avg,r.max,r.min,r.wind,r.windDir,r.rain,r.humidity,r.cloud,r.pressure].join(","));
    triggerDownload("\ufeff"+[head,...body].join("\n"),"weather_filtered.csv","text/csv;charset=utf-8");
  };

  const downloadClusters=()=>{
    const head="province,region_derived,cluster,avg_temp_derived,rain,humidi,wind,cloud,pressure";
    const body=[...clusters].sort((a,b)=>a.cluster-b.cluster||a.name.localeCompare(b.name)).map(c=>[c.name,c.region,c.cluster,c.avg.toFixed(2),c.rain.toFixed(2),c.humidity.toFixed(2),c.wind.toFixed(2),c.cloud.toFixed(2),c.pressure.toFixed(2)].join(","));
    triggerDownload("\ufeff"+[head,...body].join("\n"),`weather_clusters_k${clusterResult.k}.csv`,"text/csv;charset=utf-8");
  };

  const downloadMetrics=()=>{
    const head="model,MAE,RMSE,R2_mean_by_province,n_test,train_ratio,ridge_alpha";
    const body=scores.map(s=>[s.model,s.mae.toFixed(4),s.rmse.toFixed(4),s.r2.toFixed(4),s.n,trainRatio,ridgeAlpha].join(","));
    triggerDownload("\ufeff"+[head,...body].join("\n"),"weather_forecast_metrics.csv","text/csv;charset=utf-8");
  };

  const downloadReproJson=()=>{
    const payload={
      generatedAt:new Date().toISOString(),
      dataset:{file:"data/raw/weather.csv",rows:all.length,provinces:new Set(all.map(r=>r.province)).size,dateRange:[dateExtent[0],dateExtent.at(-1)],leapDaysPolicy:"Giữ khoảng trống 29/02, không nội suy"},
      filters:{region,province,from,to,filteredRows:filtered.length},
      clustering:{algorithm:"K-Means (tất định, chuẩn hóa Z-score)",k:clusterResult.k,silhouette:Number(clusterResult.silhouette.toFixed(4)),members:clusters.length},
      forecasting:{split:`${Math.round(trainRatio*100)}/${Math.round((1-trainRatio)*100)} theo thời gian từng địa danh`,features:["lag_1","lag_2","lag_7","mean_7","month_sin","month_cos"],ridgeAlpha,scores:scores.map(s=>({model:s.model,mae:Number(s.mae.toFixed(4)),rmse:Number(s.rmse.toFixed(4)),r2:Number(s.r2.toFixed(4)),nTest:s.n}))},
    };
    triggerDownload(JSON.stringify(payload,null,2),"reproducibility_report.json","application/json;charset=utf-8");
  };

  const nav=["Tổng quan","So sánh tỉnh","Phân cụm","Dự báo","Dữ liệu","Tái lập"];

  if(loading)return <main className="loading"><div className="spinner"/><p>Đang tải dữ liệu thời tiết…</p></main>;
  if(error)return <main className="loading"><h2>Không thể mở ứng dụng</h2><p>{error}</p><p>Hãy kiểm tra tệp <code>data/raw/weather.csv</code>.</p></main>;
  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">☼</span><span>CLIMATE<span className="brand-light">LAB</span><small>VIETNAM WEATHER ANALYTICS</small></span></a><div className="top-right"><span className="live-dot"/> DỮ LIỆU ĐÃ SẴN SÀNG <span className="top-divider"/> {new Set(all.map(r=>r.province)).size} ĐỊA DANH</div></header>
    <section className="hero"><div><div className="eyebrow"><span/> ĐỒ ÁN PHÂN TÍCH DỮ LIỆU</div><h1>Thời tiết Việt Nam,<br/><em>nhìn từ dữ liệu.</em></h1><p>Khám phá đặc trưng khí tượng theo địa danh và miền, nhận diện nhóm tương đồng và đánh giá khả năng dự báo nhiệt độ.</p></div><div className="hero-art"><div className="sun"/><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-stat"><span>PHẠM VI QUAN SÁT</span><strong>~ 12,5 năm</strong><small>01.01.2009 — 18.06.2021</small></div><div className="hero-coordinate">40<br/>ĐỊA DANH</div></div></section>
    <section className="toolbar"><div className="tabs">{nav.map((n,i)=><button key={n} onClick={()=>setTab(n)} className={tab===n?"tab active":"tab"}><span className="tab-index">0{i+1}</span>{n}</button>)}</div><div className="toolbar-actions"><button className="ghost-btn" onClick={resetDefaults} title="Khôi phục cấu hình mặc định của đồ án">↺ <span>Đặt lại</span></button><button className="download" onClick={downloadFiltered}>↓ <span>Tải dữ liệu lọc</span></button></div></section>
    <section className="filters"><div className="filter-heading"><span className="filter-icon">⌕</span><div><strong>Bộ lọc phân tích</strong><small>Tùy chỉnh phạm vi dữ liệu đang xem</small></div></div><label>MIỀN (TỰ GÁN)<select value={region} onChange={e=>{setRegion(e.target.value);setProvince("Tất cả tỉnh/thành");}}><option>Tất cả vùng</option>{regions.map(x=><option key={x}>{x}</option>)}</select></label><label>ĐỊA DANH<select value={province} onChange={e=>setProvince(e.target.value)}><option>Tất cả tỉnh/thành</option>{provinces.map(x=><option key={x}>{x}</option>)}</select></label><label>TỪ NGÀY<input type="date" value={from} min={dateExtent[0]} max={to} onChange={e=>setFrom(e.target.value)}/></label><label>ĐẾN NGÀY<input type="date" value={to} min={from} max={dateExtent.at(-1)} onChange={e=>setTo(e.target.value)}/></label></section>
    {reproNote&&<div className="repro-banner"><span>✓ {reproNote}</span><button onClick={()=>setReproNote("")}>×</button></div>}
    <div className="page-heading"><div><span className="section-label">{tab.toUpperCase()} / PHÂN TÍCH KHÍ TƯỢNG</span><h2>{tab==="Tổng quan"?"Bức tranh tổng thể":tab==="Tái lập"?"Tái lập kết quả thực nghiệm":tab}</h2></div><span className="sample-count">{fmt(filtered.length,0)} <small>quan sát trong vùng lọc</small></span></div>

    {tab==="Tổng quan"&&<>
      <section className="kpis"><article className="kpi"><div className="kpi-top"><span>NHIỆT ĐỘ TRUNG BÌNH ƯỚC TÍNH</span><span className="kpi-icon coral">°</span></div><strong>{fmt(avg(filtered.map(r=>r.avg)))}<small>°C</small></strong><p>Trung bình trên phạm vi đang chọn</p></article><article className="kpi"><div className="kpi-top"><span>LƯỢNG MƯA TRUNG BÌNH</span><span className="kpi-icon blue">↘</span></div><strong>{fmt(avg(filtered.map(r=>r.rain)))}<small>mm/ngày</small></strong><p>Theo các quan sát trong bộ lọc</p></article><article className="kpi"><div className="kpi-top"><span>ĐỘ ẨM TRUNG BÌNH</span><span className="kpi-icon violet">◌</span></div><strong>{fmt(avg(filtered.map(r=>r.humidity)),0)}<small>%</small></strong><p>Độ ẩm trung bình ngày</p></article><article className="kpi"><div className="kpi-top"><span>ĐỊA DANH</span><span className="kpi-icon green">⌖</span></div><strong>{new Set(filtered.map(r=>r.province)).size}<small>/ 40</small></strong><p>Địa phương có dữ liệu trong phạm vi</p></article></section>
      <section className="grid-main"><article className="panel trend-panel"><div className="panel-heading"><div><span className="section-label">DIỄN BIẾN THEO THỜI GIAN</span><h3>{metricInfo[metric].label}</h3></div><select className="metric-select" value={metric} onChange={e=>setMetric(e.target.value as Metric)}>{Object.entries(metricInfo).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></div><LineChart data={days} color={metricInfo[metric].color} unit={metricInfo[metric].unit}/><div className="chart-foot"><span><i style={{background:metricInfo[metric].color}}/> Trung bình ngày theo các tỉnh đang chọn</span><span>{days.length} NGÀY CÓ DỮ LIỆU</span></div></article><article className="panel rank-panel"><div className="panel-heading"><div><span className="section-label">XẾP HẠNG ĐỊA PHƯƠNG</span><h3>{metricInfo[metric].label}</h3></div><span className="mini-badge">TOP 5</span></div><div className="rank-list">{byProvince.slice(0,5).map((x,i)=><div className="rank-item" key={x.name}><span className="rank-number">0{i+1}</span><div className="rank-info"><div><strong>{x.name}</strong><small>{fmt(x.value)} {metricInfo[metric].unit}</small></div><div className="bar-track"><i style={{width:`${Math.max(3,x.value/(byProvince[0]?.value||1)*100)}%`,background:metricInfo[metric].color}}/></div></div></div>)}</div><p className="panel-note">Xếp theo giá trị trung bình trong khoảng ngày đã chọn.</p></article></section>
      <section className="bottom-grid"><article className="panel insight"><span className="section-label">GỢI Ý KHÁM PHÁ</span><h3>Đọc dữ liệu trong bối cảnh</h3><p>Bộ lọc cho phép xem biến động theo từng vùng hoặc tỉnh. Dùng các thẻ <b>So sánh tỉnh</b>, <b>Phân cụm</b> và <b>Tái lập</b> để kiểm chứng kết quả; nhiệt độ TB* = (max + min) / 2; miền tự gán. Kết quả phản ánh giai đoạn dữ liệu này.</p><div className="insight-tags"><span>EDA</span><span>CLUSTERING</span><span>FORECASTING</span><span>REPRODUCIBLE</span></div></article><article className="panel mini-table"><div className="panel-heading"><div><span className="section-label">THỐNG KÊ NHANH</span><h3>Các biến khí tượng</h3></div></div><div className="quick-stats">{[["Nhiệt độ cao nhất",avg(filtered.map(r=>r.max)),"°C"],["Nhiệt độ thấp nhất",avg(filtered.map(r=>r.min)),"°C"],["Gió trung bình",avg(filtered.map(r=>r.wind)),"km/h"],["Độ che phủ mây",avg(filtered.map(r=>r.cloud)),"%"]].map(([name,v,u])=><div key={String(name)}><span>{name}</span><b>{fmt(Number(v))} {u}</b></div>)}</div></article></section>
    </>}

    {tab==="So sánh tỉnh"&&<section className="panel full-panel"><div className="panel-heading"><div><span className="section-label">TỔNG HỢP THEO ĐỊA PHƯƠNG</span><h3>{metricInfo[metric].label}</h3></div><select className="metric-select" value={metric} onChange={e=>setMetric(e.target.value as Metric)}>{Object.entries(metricInfo).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></div><div className="compare-bars">{byProvince.slice(0,20).map(x=><div key={x.name} className="compare-row"><span>{x.name}</span><div className="bar-track"><i style={{width:`${Math.max(2,x.value/(byProvince[0]?.value||1)*100)}%`,background:metricInfo[metric].color}}/></div><b>{fmt(x.value)} {metricInfo[metric].unit}</b></div>)}</div><p className="panel-note">Giá trị là trung bình trong phạm vi ngày đã chọn.</p></section>}

    {tab==="Phân cụm"&&<section className="cluster-layout"><article className="panel cluster-summary"><div className="panel-heading"><div><span className="section-label">K-MEANS · K = {clusterResult.k}</span><h3>Nhóm địa danh có đặc trưng tương tự</h3></div><div className="panel-controls"><select className="metric-select compact-select" value={kClusters} onChange={e=>setKClusters(Number(e.target.value))}>{[2,3,4,5,6].map(k=><option key={k} value={k}>k = {k} cụm</option>)}</select><span className="mini-badge">SILHOUETTE {fmt(clusterResult.silhouette,3)}</span></div></div><p className="cluster-desc">Phân cụm dựa trên nhiệt độ TB ước tính, mưa, độ ẩm, gió, mây và áp suất (chuẩn hóa Z-score). Thay đổi số cụm k để kiểm tra độ nhạy trực tiếp.</p>{Array.from({length:clusterResult.k},(_,idx)=>idx+1).map(k=>{const members=clusters.filter(c=>c.cluster===k);return <div className="cluster-row" key={k}><span className={`cluster-dot c${k}`}/><div><strong>Cụm {k}</strong><small>{members.length} địa danh</small></div><span className="cluster-temp">{fmt(avg(members.map(x=>x.avg)))}°C</span><span className="cluster-rain">{fmt(avg(members.map(x=>x.rain)))} mm mưa</span></div>;})}</article><article className="panel cluster-members"><div className="panel-heading"><div><span className="section-label">THÀNH VIÊN CỤM</span><h3>Danh sách địa danh</h3></div><button className="download light-download" onClick={downloadClusters}>↓ Tải CSV cụm</button></div><div className="member-list">{[...clusters].sort((a,b)=>a.cluster-b.cluster||a.name.localeCompare(b.name)).map(p=><div key={p.name}><span className={`cluster-dot c${p.cluster}`}/><span>{p.name}</span><small>Cụm {p.cluster}</small></div>)}</div></article></section>}

    {tab==="Dự báo"&&<><section className="forecast-hero panel"><div><span className="section-label">DỰ BÁO MINH HỌA · NGÀY KẾ TIẾP</span><h3>{province==="Tất cả tỉnh/thành"?"Chọn một địa danh trong bộ lọc":province}</h3><p>Dùng 6 đặc trưng giống pipeline Python (lag 1, 2, 7 ngày, trung bình trượt 7 ngày và sin/cos tháng) đã chuẩn hóa Z-score. Đây là bài tập phân tích, không phải dự báo thời tiết vận hành.</p></div>{forecast&&province!=="Tất cả tỉnh/thành"&&<div className="forecast-value"><small>RIDGE (α={ridgeAlpha}) · {forecast.date}</small><strong>{fmt(forecast.ridge)}<i>°C</i></strong><span>Naive: {fmt(forecast.naive)}°C · TB 7 ngày: {fmt(forecast.ma7)}°C</span></div>}</section><section className="panel full-panel"><div className="panel-heading"><div><span className="section-label">CHIA {Math.round(trainRatio*100)} / {Math.round((1-trainRatio)*100)} THEO THỜI GIAN</span><h3>So sánh mô hình trên tập kiểm tra</h3></div><div className="panel-controls"><select className="metric-select compact-select" value={trainRatio} onChange={e=>setTrainRatio(Number(e.target.value))}><option value={0.7}>Chia 70 / 30</option><option value={0.8}>Chia 80 / 20 (chuẩn)</option><option value={0.85}>Chia 85 / 15</option></select><select className="metric-select compact-select" value={ridgeAlpha} onChange={e=>setRidgeAlpha(Number(e.target.value))}>{[0.01,0.1,1,10,100].map(a=><option key={a} value={a}>Ridge α = {a}</option>)}</select><button className="download light-download" onClick={downloadMetrics}>↓ Tải CSV điểm</button><span className="mini-badge">{fmt(scores[0]?.n||0,0)} ĐIỂM TEST</span></div></div><div className="metrics-table"><div className="metrics-head"><span>Mô hình</span><span>MAE (°C)</span><span>RMSE (°C)</span><span>R² TB tỉnh</span><span>Đánh giá</span></div>{scores.map((s,i)=><div className="metrics-row" key={s.model}><strong>{s.model}{i===0&&<em>TỐT NHẤT</em>}</strong><span>{fmt(s.mae,4)}</span><span>{fmt(s.rmse,4)}</span><span>{fmt(s.r2,4)}</span><div className="bar-track"><i style={{width:`${Math.max(8,(1-(s.mae-(scores[0]?.mae||0))/((scores.at(-1)?.mae||1)-(scores[0]?.mae||0)||1))*100)}%`,background:i===0?"var(--teal)":"#9bb6ac"}}/></div></div>)}</div><p className="panel-note">Độ trễ, trung bình trượt và chuẩn hóa Z-score chỉ khớp trên tập huấn luyện của từng địa danh; ngày nhuận 29/02 bị thiếu được giữ làm khoảng trống. MAE/RMSE càng thấp và R² càng cao càng tốt.</p></section></>}

    {tab==="Dữ liệu"&&<section className="panel full-panel"><div className="panel-heading"><div><span className="section-label">BẢNG QUAN SÁT</span><h3>Dữ liệu thời tiết đã lọc</h3></div><button className="download light-download" onClick={downloadFiltered}>↓ Tải CSV</button></div><div className="table-wrap"><table><thead><tr>{["Ngày","Địa danh","Miền (tự gán)","Nhiệt độ TB*","Max","Min","Mưa","Độ ẩm","Gió","Hướng gió","Mây","Áp suất"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{filtered.slice(0,250).map((r,i)=><tr key={`${r.province}-${r.date}-${i}`}><td>{r.date}</td><td>{r.province}</td><td>{r.region}</td><td>{fmt(r.avg)}°C</td><td>{fmt(r.max)}°C</td><td>{fmt(r.min)}°C</td><td>{fmt(r.rain)} mm</td><td>{fmt(r.humidity,0)}%</td><td>{fmt(r.wind)} km/h</td><td>{r.windDir}</td><td>{fmt(r.cloud)}%</td><td>{fmt(r.pressure,0)} hPa</td></tr>)}</tbody></table></div><p className="panel-note">Hiển thị tối đa 250 dòng đầu; nút tải CSV xuất toàn bộ {fmt(filtered.length,0)} quan sát đang lọc. TB* = (max + min) / 2; miền được nhóm dự án tự gán.</p></section>}

    {tab==="Tái lập"&&<>
      <section className="panel full-panel repro-hero">
        <div>
          <span className="section-label">REPRODUCIBILITY · KIỂM CHỨNG KẾT QUẢ</span>
          <h3>Tái lập trực tiếp từ dữ liệu gốc</h3>
          <p>Toàn bộ bảng số liệu, phân cụm và đánh giá dự báo trên ứng dụng đều được tính toán tất định trực tiếp từ <code>data/raw/weather.csv</code>. Bấm nút bên dưới để khôi phục đúng cấu hình báo cáo hoặc xuất hồ sơ kết quả để đối chiếu.</p>
        </div>
        <div className="repro-actions">
          <button className="download" onClick={resetDefaults}>↺ Tái lập cấu hình chuẩn</button>
          <button className="ghost-btn" onClick={downloadReproJson}>↓ Tải hồ sơ JSON</button>
          <button className="ghost-btn" onClick={downloadMetrics}>↓ Tải CSV dự báo</button>
          <button className="ghost-btn" onClick={downloadClusters}>↓ Tải CSV phân cụm</button>
        </div>
      </section>
      <section className="bottom-grid">
        <article className="panel">
          <span className="section-label">THÔNG SỐ THỰC NGHIỆM ĐANG CHẠY</span>
          <h3>Cấu hình dữ liệu & mô hình</h3>
          <div className="quick-stats">
            <div><span>Tệp đầu vào</span><b>data/raw/weather.csv</b></div>
            <div><span>Tổng quan sát / Địa danh</span><b>{fmt(all.length,0)} dòng / {new Set(all.map(r=>r.province)).size} địa danh</b></div>
            <div><span>Khoảng thời gian gốc</span><b>{dateExtent[0]} → {dateExtent.at(-1)}</b></div>
            <div><span>Ngày nhuận 29/02 bị thiếu</span><b>Giữ khoảng trống (không nội suy)</b></div>
            <div><span>Giao thức chia dữ liệu</span><b>{Math.round(trainRatio*100)}/{Math.round((1-trainRatio)*100)} theo thời gian từng tỉnh</b></div>
            <div><span>Đặc trưng dự báo (6 biến)</span><b>lag_1, lag_2, lag_7, mean_7, sin/cos tháng</b></div>
            <div><span>Tham số đang chọn</span><b>K-Means k = {clusterResult.k} · Ridge α = {ridgeAlpha}</b></div>
            <div><span>Kết quả tốt nhất hiện tại</span><b>{scores[0]?.model} · MAE {fmt(scores[0]?.mae||0,4)}°C · R² {fmt(scores[0]?.r2||0,4)}</b></div>
          </div>
        </article>
        <article className="panel insight">
          <span className="section-label">TÁI LẬP TRÊN PYTHON (NOTEBOOK &amp; SRC)</span>
          <h3>Đối chiếu với mã nguồn Python</h3>
          <p>Pipeline Python dùng cùng tập dữ liệu, cùng 6 đặc trưng dự báo, chuẩn hóa Z-score trên tập train, chia thời gian 80/20 và cố định <code>random_state = 42</code> (kèm thêm Agglomerative Ward và Random Forest).</p>
          <pre className="repro-code">{`# Cài thư viện đúng phiên bản\npip install -r requirements.txt\n\n# Chạy lại 3 notebook phân tích\njupyter notebook notebooks/\n\n# Chạy lại ứng dụng web\nnpm.cmd install && npm.cmd run dev`}</pre>
          <div className="insight-tags"><span>SEED = 42</span><span>SPLIT 80/20</span><span>ZERO LEAKAGE</span></div>
        </article>
      </section>
    </>}

    <footer><span>CLIMATELAB <i>·</i> PHÂN TÍCH DỮ LIỆU THỜI TIẾT VIỆT NAM</span><span>NGUỒN DỮ LIỆU CỤC BỘ · {all.length.toLocaleString("vi-VN")} QUAN SÁT</span></footer>
  </main>;
}
