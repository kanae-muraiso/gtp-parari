// Focus writing: replace only title metadata. No source change on opening or closing.
export function focusPageTitle(raw:string):string {
 const explicit=raw.match(/^[ \t]*title[ \t]*:[ \t]*([^\r\n]*)/im);
 if(explicit)return explicit[1].trim();
 return raw.match(/^[ \t]*\[(?:PAGE|PAGEINFO)(?::[^\]\r\n]+)?(?:[ \t]+[^\]\r\n]*)?\][ \t]*([^\r\n]*)/i)?.[1]?.trim()??"";
}
export function replaceFocusPageTitle(raw:string,value:string):string {
 const title=value.replace(/[\r\n]+/g," ").trim();
 if(title===focusPageTitle(raw))return raw;
 const header=/^([ \t]*\[(?:PAGE|PAGEINFO)(?::[^\]\r\n]+)?(?:[ \t]+[^\]\r\n]*)?\])([ \t]*)([^\r\n]*)/i;
 if(!header.test(raw))return raw;
 const newline=raw.includes("\r\n")?"\r\n":"\n";
 const next=raw.replace(header,(_match,tag:string,_space:string,tail:string)=>tag+(tail.trim()&&title?" "+title:""));
 const meta=/^([ \t]*title[ \t]*:)[^\r\n]*/im;
 if(meta.test(next))return next.replace(meta,(_match,prefix:string)=>prefix+(title?" "+title:""));
 return next.replace(header,match=>match+newline+"title: "+title);
}
