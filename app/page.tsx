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
const features=(v:number[])=>[1,v.at(-1)!,v.at(-2)!,v.at(-7)!,avg(v.slice(-7))];
function ridgeFromExamples(xs:number[][],ys:number[]){
  const p=5,A=Array.from({length:p},()=>Array(p).fill(0)),b=Array(p).fill(0);
  xs.forEach((x,i)=>{for(let j=0;j<p;j++){b[j]+=x[j]*ys[i];for(let k=0;k<p;k++)A[j][k]+=x[j]*x[k];}});
  for(let j=1;j<p;j++)A[j][j]+=1;
  return solve(A,b);
}
function ridgeFit(history:number[]){const xs:number[][]=[],ys:number[]=[];for(let i=7;i<history.length;i++){xs.push(features(history.slice(0,i)));ys.push(history[i]);}return ridgeFromExamples(xs,ys);}
const shiftDay=(date:string,days:number)=>new Date(Date.parse(`${date}T00:00:00Z`)+days*86400000).toISOString().slice(0,10);
function featuresAt(date:string,byDate:Map<string,number>){const prev=[1,2,3,4,5,6,7].map(n=>byDate.get(shiftDay(date,-n)));if(prev.some(v=>v===undefined))return null;const values=prev as number[];return [1,values[0],values[1],values[6],avg(values)];}
function forecastScores(rows:Weather[]){
  const scores=new Map<string,{actual:number[];pred:number[]}>();
  for(const name of ["Naive (ngày trước)","Trung bình 7 ngày","ARIMA(1,0,0)","Ridge"] as const)scores.set(name,{actual:[],pred:[]});
  for(const [,series] of grouped(rows,r=>r.province)){
    const ordered=series.sort((a,b)=>a.date.localeCompare(b.date));if(ordered.length<25)continue;
    const cut=Math.floor(ordered.length*.8),cutDate=ordered[cut].date,byDate=new Map(ordered.map(r=>[r.date,r.avg]));
    const trainPairs=ordered.filter(r=>r.date<cutDate).map(r=>({row:r,x:featuresAt(r.date,byDate)})).filter(p=>p.x!==null);
    if(trainPairs.length<20)continue;
    const trainX=trainPairs.map(p=>p.x as number[]),trainY=trainPairs.map(p=>p.row.avg),coef=ridgeFromExamples(trainX,trainY);
    const mx=avg(trainX.map(x=>x[1])),my=avg(trainY),den=trainX.reduce((s,x)=>s+(x[1]-mx)**2,0)||1;
    const arSlope=trainX.reduce((s,x,i)=>s+(x[1]-mx)*(trainY[i]-my),0)/den,arIntercept=my-arSlope*mx;
    for(const row of ordered.filter(r=>r.date>=cutDate)){
      const x=featuresAt(row.date,byDate);if(!x)continue;const actual=row.avg,ridge=coef.reduce((s,c,j)=>s+c*x[j],0);
      const values:[string,number][]=[["Naive (ngày trước)",x[1]],["Trung bình 7 ngày",x[4]],["ARIMA(1,0,0)",arIntercept+arSlope*x[1]],["Ridge",ridge]];
      for(const [name,pred] of values){scores.get(name)!.actual.push(actual);scores.get(name)!.pred.push(pred);}
    }
  }
  return [...scores].map(([model,v])=>({model,mae:avg(v.actual.map((x,i)=>Math.abs(x-v.pred[i]))),rmse:Math.sqrt(avg(v.actual.map((x,i)=>(x-v.pred[i])**2))),n:v.actual.length})).sort((a,b)=>a.mae-b.mae);
}
function kmeans(rows:Weather[],k=4){
  const provinces=[...grouped(rows,r=>r.province)].map(([name,rs])=>({name,region:rs[0].region,avg:avg(rs.map(r=>r.avg)),rain:avg(rs.map(r=>r.rain)),humidity:avg(rs.map(r=>r.humidity)),wind:avg(rs.map(r=>r.wind)),cloud:avg(rs.map(r=>r.cloud)),pressure:avg(rs.map(r=>r.pressure))}));
  if(!provinces.length)return {members:[],silhouette:0};
  k=Math.min(k,provinces.length);
  const cols=["avg","rain","humidity","wind","cloud","pressure"] as const,means=cols.map(c=>avg(provinces.map(p=>p[c]))),stds=cols.map((c,j)=>Math.sqrt(avg(provinces.map(p=>(p[c]-means[j])**2))||1));
  const x=provinces.map(p=>cols.map((c,j)=>(p[c]-means[j])/stds[j]));let centers=Array.from({length:k},(_,i)=>[...x[Math.floor(i*x.length/k)]]),labels=Array(x.length).fill(0);
  for(let t=0;t<30;t++){for(let i=0;i<x.length;i++)labels[i]=centers.map(c=>c.reduce((s,v,j)=>s+(v-x[i][j])**2,0)).indexOf(Math.min(...centers.map(c=>c.reduce((s,v,j)=>s+(v-x[i][j])**2,0))));
    centers=centers.map((c,cluster)=>{const pts=x.filter((_,i)=>labels[i]===cluster);return pts.length?c.map((_,j)=>avg(pts.map(p=>p[j]))):c;});}
  const members=provinces.map((p,i)=>({...p,cluster:labels[i]+1}));
  const distances=(i:number,j:number)=>Math.sqrt(x[i].reduce((s,v,d)=>s+(v-x[j][d])**2,0));
  const silhouettes=members.map((p,i)=>{const own=members.map((q,j)=>j!==i&&q.cluster===p.cluster?distances(i,j):NaN).filter(Number.isFinite);if(!own.length)return 0;
    const a=avg(own), other=[1,2,3,4].filter(c=>c!==p.cluster).map(c=>avg(members.map((q,j)=>q.cluster===c?distances(i,j):NaN).filter(Number.isFinite))).filter(v=>v>0),b=Math.min(...other);return Number.isFinite(b)?(b-a)/Math.max(a,b):0;});
  return {members,silhouette:avg(silhouettes)};
}

export default function Home(){
  const [all,setAll]=useState<Weather[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const [tab,setTab]=useState("Tổng quan"),[region,setRegion]=useState("Tất cả vùng"),[province,setProvince]=useState("Tất cả tỉnh/thành");
  const [metric,setMetric]=useState<Metric>("avg"),[from,setFrom]=useState(""),[to,setTo]=useState("");
  useEffect(()=>{fetch("/api/weather").then(async r=>{if(!r.ok)throw new Error("Không tải được dữ liệu thời tiết.");return r.json();}).then((d:Weather[])=>{setAll(d);setFrom(d.map(x=>x.date).sort()[0]||"");setTo(d.map(x=>x.date).sort().at(-1)||"");}).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
  const regions=useMemo(()=>[...new Set(all.map(r=>r.region))].sort(),[all]);
  const dateExtent=useMemo(()=>all.map(r=>r.date).sort(),[all]);
  const provinces=useMemo(()=>[...new Set(all.filter(r=>region==="Tất cả vùng"||r.region===region).map(r=>r.province))].sort(),[all,region]);
  const filtered=useMemo(()=>all.filter(r=>(region==="Tất cả vùng"||r.region===region)&&(province==="Tất cả tỉnh/thành"||r.province===province)&&(!from||r.date>=from)&&(!to||r.date<=to)),[all,region,province,from,to]);
  const days=useMemo(()=>[...grouped(filtered,r=>r.date)].sort(([a],[b])=>a.localeCompare(b)).map(([date,rs])=>({label:date.slice(5),value:avg(rs.map(r=>r[metric]))})),[filtered,metric]);
  const byProvince=useMemo(()=>[...grouped(filtered,r=>r.province)].map(([name,rs])=>({name,value:avg(rs.map(r=>r[metric]))})).sort((a,b)=>b.value-a.value),[filtered,metric]);
  const clusterData=useMemo(()=>all.filter(r=>(region==="Tất cả vùng"||r.region===region)&&(!from||r.date>=from)&&(!to||r.date<=to)),[all,region,from,to]);
  const clusterResult=useMemo(()=>kmeans(clusterData),[clusterData]);
  const clusters=clusterResult.members;
  const scores=useMemo(()=>forecastScores(all),[all]);
  const provinceRows=all.filter(r=>r.province===province).sort((a,b)=>a.date.localeCompare(b.date));
  const forecast=useMemo(()=>{const h=provinceRows.map(r=>r.avg);if(h.length<10)return null;const c=ridgeFit(h),x=features(h);return {date:new Date(`${provinceRows.at(-1)!.date}T00:00:00`).toLocaleDateString("vi-VN"),naive:h.at(-1)!,ma7:avg(h.slice(-7)),ridge:c.reduce((s,v,i)=>s+v*x[i],0)};},[provinceRows]);
  const download=()=>{const head="province,region_derived,date,avg_temp_derived,max,min,wind,wind_d,rain,humidi,cloud,pressure";const body=filtered.map(r=>[r.province,r.region,r.date,r.avg,r.max,r.min,r.wind,r.windDir,r.rain,r.humidity,r.cloud,r.pressure].join(","));const blob=new Blob(["\ufeff"+[head,...body].join("\n")],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="weather_filtered.csv";a.click();URL.revokeObjectURL(url);};
  const nav=["Tổng quan","So sánh tỉnh","Phân cụm","Dự báo","Dữ liệu"];

  if(loading)return <main className="loading"><div className="spinner"/><p>Đang tải dữ liệu thời tiết…</p></main>;
  if(error)return <main className="loading"><h2>Không thể mở ứng dụng</h2><p>{error}</p><p>Hãy kiểm tra tệp <code>data/raw/weather.csv</code>.</p></main>;
  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">☼</span><span>CLIMATE<span className="brand-light">LAB</span><small>VIETNAM WEATHER ANALYTICS</small></span></a><div className="top-right"><span className="live-dot"/> DỮ LIỆU ĐÃ SẴN SÀNG <span className="top-divider"/> {new Set(all.map(r=>r.province)).size} ĐỊA DANH</div></header>
    <section className="hero"><div><div className="eyebrow"><span/> ĐỒ ÁN PHÂN TÍCH DỮ LIỆU</div><h1>Thời tiết Việt Nam,<br/><em>nhìn từ dữ liệu.</em></h1><p>Khám phá đặc trưng khí tượng theo địa danh và miền, nhận diện nhóm tương đồng và đánh giá khả năng dự báo nhiệt độ.</p></div><div className="hero-art"><div className="sun"/><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-stat"><span>PHẠM VI QUAN SÁT</span><strong>~ 12,5 năm</strong><small>01.01.2009 — 18.06.2021</small></div><div className="hero-coordinate">40<br/>ĐỊA DANH</div></div></section>
    <section className="toolbar"><div className="tabs">{nav.map((n,i)=><button key={n} onClick={()=>setTab(n)} className={tab===n?"tab active":"tab"}><span className="tab-index">0{i+1}</span>{n}</button>)}</div><button className="download" onClick={download}>↓ <span>Tải dữ liệu lọc</span></button></section>
    <section className="filters"><div className="filter-heading"><span className="filter-icon">⌕</span><div><strong>Bộ lọc phân tích</strong><small>Tùy chỉnh phạm vi dữ liệu đang xem</small></div></div><label>MIỀN (TỰ GÁN)<select value={region} onChange={e=>{setRegion(e.target.value);setProvince("Tất cả tỉnh/thành");}}><option>Tất cả vùng</option>{regions.map(x=><option key={x}>{x}</option>)}</select></label><label>ĐỊA DANH<select value={province} onChange={e=>setProvince(e.target.value)}><option>Tất cả tỉnh/thành</option>{provinces.map(x=><option key={x}>{x}</option>)}</select></label><label>TỪ NGÀY<input type="date" value={from} min={dateExtent[0]} max={to} onChange={e=>setFrom(e.target.value)}/></label><label>ĐẾN NGÀY<input type="date" value={to} min={from} max={dateExtent.at(-1)} onChange={e=>setTo(e.target.value)}/></label></section>
    <div className="page-heading"><div><span className="section-label">{tab.toUpperCase()} / PHÂN TÍCH KHÍ TƯỢNG</span><h2>{tab==="Tổng quan"?"Bức tranh tổng thể":tab}</h2></div><span className="sample-count">{fmt(filtered.length,0)} <small>quan sát trong vùng lọc</small></span></div>
    {tab==="Tổng quan"&&<>
      <section className="kpis"><article className="kpi"><div className="kpi-top"><span>NHIỆT ĐỘ TRUNG BÌNH ƯỚC TÍNH</span><span className="kpi-icon coral">°</span></div><strong>{fmt(avg(filtered.map(r=>r.avg)))}<small>°C</small></strong><p>Trung bình trên phạm vi đang chọn</p></article><article className="kpi"><div className="kpi-top"><span>LƯỢNG MƯA TRUNG BÌNH</span><span className="kpi-icon blue">↘</span></div><strong>{fmt(avg(filtered.map(r=>r.rain)))}<small>mm/ngày</small></strong><p>Theo các quan sát trong bộ lọc</p></article><article className="kpi"><div className="kpi-top"><span>ĐỘ ẨM TRUNG BÌNH</span><span className="kpi-icon violet">◌</span></div><strong>{fmt(avg(filtered.map(r=>r.humidity)),0)}<small>%</small></strong><p>Độ ẩm trung bình ngày</p></article><article className="kpi"><div className="kpi-top"><span>ĐỊA DANH</span><span className="kpi-icon green">⌖</span></div><strong>{new Set(filtered.map(r=>r.province)).size}<small>/ 40</small></strong><p>Địa phương có dữ liệu trong phạm vi</p></article></section>
      <section className="grid-main"><article className="panel trend-panel"><div className="panel-heading"><div><span className="section-label">DIỄN BIẾN THEO THỜI GIAN</span><h3>{metricInfo[metric].label}</h3></div><select className="metric-select" value={metric} onChange={e=>setMetric(e.target.value as Metric)}>{Object.entries(metricInfo).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></div><LineChart data={days} color={metricInfo[metric].color} unit={metricInfo[metric].unit}/><div className="chart-foot"><span><i style={{background:metricInfo[metric].color}}/> Trung bình ngày theo các tỉnh đang chọn</span><span>{days.length} NGÀY CÓ DỮ LIỆU</span></div></article><article className="panel rank-panel"><div className="panel-heading"><div><span className="section-label">XẾP HẠNG ĐỊA PHƯƠNG</span><h3>{metricInfo[metric].label}</h3></div><span className="mini-badge">TOP 5</span></div><div className="rank-list">{byProvince.slice(0,5).map((x,i)=><div className="rank-item" key={x.name}><span className="rank-number">0{i+1}</span><div className="rank-info"><div><strong>{x.name}</strong><small>{fmt(x.value)} {metricInfo[metric].unit}</small></div><div className="bar-track"><i style={{width:`${Math.max(3,x.value/(byProvince[0]?.value||1)*100)}%`,background:metricInfo[metric].color}}/></div></div></div>)}</div><p className="panel-note">Xếp theo giá trị trung bình trong khoảng ngày đã chọn.</p></article></section>
      <section className="bottom-grid"><article className="panel insight"><span className="section-label">GỢI Ý KHÁM PHÁ</span><h3>Đọc dữ liệu trong bối cảnh</h3><p>Bộ lọc cho phép xem biến động theo từng vùng hoặc tỉnh. Dùng các thẻ <b>So sánh tỉnh</b> và <b>Phân cụm</b> để tìm điểm tương đồng; nhiệt độ TB* = (max + min) / 2; miền tự gán. Kết quả phản ánh giai đoạn dữ liệu này.</p><div className="insight-tags"><span>EDA</span><span>CLUSTERING</span><span>FORECASTING</span></div></article><article className="panel mini-table"><div className="panel-heading"><div><span className="section-label">THỐNG KÊ NHANH</span><h3>Các biến khí tượng</h3></div></div><div className="quick-stats">{[["Nhiệt độ cao nhất",avg(filtered.map(r=>r.max)),"°C"],["Nhiệt độ thấp nhất",avg(filtered.map(r=>r.min)),"°C"],["Gió tối đa",avg(filtered.map(r=>r.wind)),"km/h"],["Độ che phủ mây",avg(filtered.map(r=>r.cloud)),""]].map(([name,v,u])=><div key={String(name)}><span>{name}</span><b>{fmt(Number(v))} {u}</b></div>)}</div></article></section>
    </>}
    {tab==="So sánh tỉnh"&&<section className="panel full-panel"><div className="panel-heading"><div><span className="section-label">TỔNG HỢP THEO ĐỊA PHƯƠNG</span><h3>{metricInfo[metric].label}</h3></div><select className="metric-select" value={metric} onChange={e=>setMetric(e.target.value as Metric)}>{Object.entries(metricInfo).map(([k,v])=><option key={k} value={k}>{v.label}</option>)}</select></div><div className="compare-bars">{byProvince.slice(0,20).map(x=><div key={x.name} className="compare-row"><span>{x.name}</span><div className="bar-track"><i style={{width:`${Math.max(2,x.value/(byProvince[0]?.value||1)*100)}%`,background:metricInfo[metric].color}}/></div><b>{fmt(x.value)} {metricInfo[metric].unit}</b></div>)}</div><p className="panel-note">Giá trị là trung bình trong phạm vi ngày đã chọn.</p></section>}
    {tab==="Phân cụm"&&<section className="cluster-layout"><article className="panel cluster-summary"><div className="panel-heading"><div><span className="section-label">K-MEANS · K = 4</span><h3>Nhóm địa danh có đặc trưng tương tự</h3></div><span className="mini-badge">SILHOUETTE {fmt(clusterResult.silhouette,3)}</span></div><p className="cluster-desc">Phân cụm dựa trên nhiệt độ TB ước tính, mưa, độ ẩm, gió, mây và áp suất. Các biến được chuẩn hóa trước khi tính khoảng cách.</p>{[1,2,3,4].map(k=>{const members=clusters.filter(c=>c.cluster===k);return <div className="cluster-row" key={k}><span className={`cluster-dot c${k}`}/><div><strong>Cụm {k}</strong><small>{members.length} địa danh</small></div><span className="cluster-temp">{fmt(avg(members.map(x=>x.avg)))}°C</span><span className="cluster-rain">{fmt(avg(members.map(x=>x.rain)))} mm mưa</span></div>;})}</article><article className="panel cluster-members"><span className="section-label">THÀNH VIÊN CỤM</span><h3>Danh sách địa danh</h3><div className="member-list">{[...clusters].sort((a,b)=>a.cluster-b.cluster||a.name.localeCompare(b.name)).map(p=><div key={p.name}><span className={`cluster-dot c${p.cluster}`}/><span>{p.name}</span><small>Cụm {p.cluster}</small></div>)}</div></article></section>}
    {tab==="Dự báo"&&<><section className="forecast-hero panel"><div><span className="section-label">DỰ BÁO MINH HỌA · NGÀY KẾ TIẾP</span><h3>{province==="Tất cả tỉnh/thành"?"Chọn một địa danh trong bộ lọc":province}</h3><p>Dùng độ trễ nhiệt độ gần nhất để tạo dự báo cơ bản. Đây là bài tập phân tích, không phải dự báo thời tiết vận hành.</p></div>{forecast&&province!=="Tất cả tỉnh/thành"&&<div className="forecast-value"><small>RIDGE · {new Date(new Date(`${provinceRows.at(-1)!.date}T00:00:00`).getTime()+86400000).toLocaleDateString("vi-VN")}</small><strong>{fmt(forecast.ridge)}<i>°C</i></strong><span>Naive: {fmt(forecast.naive)}°C · TB 7 ngày: {fmt(forecast.ma7)}°C</span></div>}</section><section className="panel full-panel"><div className="panel-heading"><div><span className="section-label">CHIA 80 / 20 THEO THỜI GIAN</span><h3>So sánh mô hình trên tập kiểm tra</h3></div><span className="mini-badge">{fmt(scores[0]?.n||0,0)} ĐIỂM TEST</span></div><div className="metrics-table"><div className="metrics-head"><span>Mô hình</span><span>MAE (°C)</span><span>RMSE (°C)</span><span>Đánh giá</span></div>{scores.map((s,i)=><div className="metrics-row" key={s.model}><strong>{s.model}{i===0&&<em>TỐT NHẤT</em>}</strong><span>{fmt(s.mae,3)}</span><span>{fmt(s.rmse,3)}</span><div className="bar-track"><i style={{width:`${Math.max(5,(1-s.mae/(scores.at(-1)?.mae||1))*100)}%`}}/></div></div>)}</div><p className="panel-note">Độ trễ và trung bình trượt chỉ sử dụng dữ liệu quá khứ. MAE/RMSE càng thấp càng tốt.</p></section></>}
    {tab==="Dữ liệu"&&<section className="panel full-panel"><div className="panel-heading"><div><span className="section-label">BẢNG QUAN SÁT</span><h3>Dữ liệu thời tiết đã lọc</h3></div><button className="download light-download" onClick={download}>↓ Tải CSV</button></div><div className="table-wrap"><table><thead><tr>{["Ngày","Địa danh","Miền (tự gán)","Nhiệt độ TB*","Max","Min","Mưa","Độ ẩm","Gió","Hướng gió","Mây","Áp suất"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{filtered.slice(0,250).map((r,i)=><tr key={`${r.province}-${r.date}-${i}`}><td>{r.date}</td><td>{r.province}</td><td>{r.region}</td><td>{fmt(r.avg)}°C</td><td>{fmt(r.max)}°C</td><td>{fmt(r.min)}°C</td><td>{fmt(r.rain)} mm</td><td>{fmt(r.humidity,0)}%</td><td>{fmt(r.wind)} km/h</td><td>{r.windDir}</td><td>{fmt(r.cloud)}%</td><td>{fmt(r.pressure,0)} hPa</td></tr>)}</tbody></table></div><p className="panel-note">Hiển thị tối đa 250 dòng đầu; nút tải CSV xuất toàn bộ {fmt(filtered.length,0)} quan sát đang lọc. TB* = (max + min) / 2; miền được nhóm dự án tự gán.</p></section>}
    <footer><span>CLIMATELAB <i>·</i> PHÂN TÍCH DỮ LIỆU THỜI TIẾT VIỆT NAM</span><span>NGUỒN DỮ LIỆU CỤC BỘ · {all.length.toLocaleString("vi-VN")} QUAN SÁT</span></footer>
  </main>;
}
