import React from 'react';
import { parsePesoResume } from './pesoResumeParser';
export function PesoResumeSheet({text,fallbackName}){
const h=React.createElement,d=parsePesoResume(text),nm=d.name||fallbackName||'Applicant';
const has=Boolean(d.objective||d.education||d.experience||d.skills||d.trainings||d.projects);
if(has===false)return h('pre',{style:{margin:0,padding:16,borderRadius:10,background:'#f8fafc',border:'1px solid #e2e8f0',fontSize:12.5,whiteSpace:'pre-wrap',maxHeight:460,overflowY:'auto',lineHeight:1.55}},text);
function sec(h,t,b){return h('div',{key:t,style:{borderTop:'1px solid #e2e8f0',paddingTop:10}},h('div',{style:{fontSize:11.5,fontWeight:800,letterSpacing:'0.06em',textTransform:'uppercase',color:'#0f5132',marginBottom:6,background:'#ecfdf5',padding:'4px 8px',borderRadius:4,borderLeft:'3px solid #059669'}},t),b);}
function row(h,k,v){return v?h('div',{key:k,style:{display:'grid',gridTemplateColumns:'140px 1fr',gap:8,fontSize:12.5}},h('span',{style:{fontWeight:700,color:'#475569'}},k),h('span',{style:{color:'#0f172a'}},v)):null;}
function fmt(h,v){return h('div',{style:{display:'grid',gap:3,fontSize:12.5,color:'#1e293b',lineHeight:1.5}},String(v).split('\n').map(x=>x.trim()).filter(Boolean).map((l,i)=>{if(l.startsWith('- '))return h('div',{key:i,style:{paddingLeft:14,position:'relative'}},h('span',{style:{position:'absolute',left:3}},String.fromCharCode(8226)),l.slice(2));const m=l.match(/^(Technical Skills|Core Competencies|Capstone \/ Project|Additional Info)\s+(.*)$/i);if(m)return h('div',{key:i},h('strong',null,m[1]+': '),m[2]);const dt=/^(19|20)\d{2}\b|^(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+\d{4}/i.test(l);return h('div',{key:i,style:dt?{fontWeight:700,color:'#0f172a',marginTop:i>0?6:0}:undefined},l);}));}
const info=[row(h,'Complete Address',d.address),row(h,'Contact Number',d.contact),row(h,'E-mail Address',d.email)].filter(Boolean);
const secs=[['Career Objective',d.objective],['Education',d.education],['Work Experience',d.experience],['Skills',d.skills],['Trainings and Certifications',d.trainings],['Projects or Other Qualifications',d.projects]].filter(p=>p[1]);
return h('div',{style:{border:'1px solid #cbd5e1',borderTop:'4px solid #059669',borderRadius:10,padding:20,background:'#fff',color:'#0f172a',display:'grid',gap:12,maxHeight:560,overflowY:'auto'}},
h('div',{style:{textAlign:'center',borderBottom:'2px solid #0f172a',paddingBottom:12}},
h('div',{style:{fontSize:11,fontWeight:800,letterSpacing:'0.08em',color:'#059669'}},'PUBLIC EMPLOYMENT SERVICE OFFICE (PESO) '+String.fromCharCode(8212)+' AGOO, LA UNION'),
h('div',{style:{fontSize:10,fontWeight:600,letterSpacing:'0.05em',color:'#64748b',marginTop:2}},'PRESCRIBED APPLICANT RESUME FORMAT'),
h('div',{style:{fontSize:20,fontWeight:800,marginTop:8}},nm),
d.headline&&h('div',{style:{fontSize:13,fontWeight:600,color:'#475569',marginTop:2}},d.headline)),
info.length>0&&sec(h,'Personal Information',h('div',{style:{display:'grid',gap:4}},info)),
secs.map(p=>sec(h,p[0],fmt(h,p[1]))));}
export default PesoResumeSheet;
