// Private title matching only: never infer artist ownership from a title.
export function matchStudioTitles(projects:{id:string;name:string;revision:number}[],titles:unknown){
 if(!Array.isArray(titles)||titles.length<1||titles.length>50||titles.some(t=>typeof t!=='string'||!t.trim()||t.length>60))throw Error('Titres invalides.');
 const key=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
 const unique=new Set<string>();
 return (titles as string[]).map(title=>{
  const normalized=key(title);if(unique.has(normalized))throw Error('Titre demandé plusieurs fois.');unique.add(normalized);
  const matches=projects.filter(p=>key(p.name)===normalized);
  return {title,status:matches.length===0?'missing':matches.length===1?'matched':'ambiguous',matches};
 });
}
