"use client";
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { type ReactNode } from "react";
import { type Risk } from "../lib/dss";

export function Panel({title,subtitle,action,children,className=""}:{title?:string;subtitle?:string;action?:ReactNode;children:ReactNode;className?:string}) {
  return <section className={`panel ${className}`}>
    {(title||action)&&<div className="panel-head"><div><h3>{title}</h3>{subtitle&&<p>{subtitle}</p>}</div>{action}</div>}
    {children}
  </section>;
}
export function Status({risk,label}:{risk:Risk;label?:string}) {
  return <span className={`risk risk-${risk}`}><span className="risk-dot"/>{label??(risk==="critical"?"Nguy cơ cao":risk==="warning"?"Cần theo dõi":"Ổn định")}</span>;
}
export function Meter({value,color,thin=false}:{value:number;color?:string;thin?:boolean}) {
  return <div className={`meter ${thin?"meter-thin":""}`} role="progressbar" aria-valuenow={Math.min(value,100)} aria-valuemin={0} aria-valuemax={100}>
    <div className="meter-fill" style={{width:`${Math.min(100,Math.max(0,value))}%`,background:color??(value>=95?"#dc7558":value>=85?"#e6ac56":"#2f9f98")}} />
  </div>;
}
export function Metric({title,value,detail,icon:Icon,tone="teal",change,changeDown=false,onOpen,action}:{title:string;value:string;detail:string;icon:LucideIcon;tone?:"teal"|"blue"|"amber"|"rose";change?:string;changeDown?:boolean;onOpen?:()=>void;action?:string}) {
  const content=<>

    <span className="metric-top"><span className="metric-label">{title}</span><span className={`metric-icon ${tone}`}><Icon size={19}/></span></span>
    <span className="metric-number">{value}</span>
    <span className="metric-foot"><span>{detail}</span>{change&&<span className={`metric-change ${changeDown?"down":""}`}>{changeDown?<ArrowDownRight size={13}/>:<ArrowUpRight size={13}/>} {change}</span>}</span>
  </>;
  return onOpen?<button type="button" className="metric metric-action" onClick={onOpen}>{content}<span className="metric-link">{action} <ArrowUpRight size={14}/></span></button>:<div className="metric">{content}</div>;
}
export function Empty({children}:{children:ReactNode}) {return <div className="empty">{children}</div>;}
export const tooltipStyle = { background:"#122c3f",border:"none",borderRadius:12,color:"#fff",fontSize:12,padding:"10px 12px",boxShadow:"0 10px 30px #17384a22" };
