// Search only metadata already selected for the authenticated owner.
export type LibraryProject={id:string;name:string;revision:number;created_at:number;updated_at:number};
export function searchLibrary(rows:LibraryProject[],query:unknown,limit:unknown=50,offset:unknown=0){
 if(typeof query!=='string'||query.length>100||typeof limit!=='number'||!Number.isInteger(limit)||limit<1||limit>100||typeof offset!=='number'||!Number.isInteger(offset)||offset<0||offset>200)throw Error('Paramètres de recherche invalides.');
 const normalize=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
 const q=normalize(query);
 const matches=rows.filter(row=>normalize(row.name).includes(q));
 return {total:matches.length,projects:matches.slice(offset,offset+limit),nextOffset:offset+limit<matches.length?offset+limit:null};
}
export function matchLibraryTitles(rows:LibraryProject[],titles:unknown){
 if(!Array.isArray(titles)||titles.length<1||titles.length>50||titles.some(t=>typeof t!=='string'||!t.trim()||t.length>60))throw Error('Titres invalides.');
 const normalize=(s:string)=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
 return titles.map((title:string)=>{
  const matches=rows.filter(r=>normalize(r.name)===normalize(title));
  return {title,status:matches.length===0?'missing':matches.length===1?'found':'ambiguous',matches};
 });
}
