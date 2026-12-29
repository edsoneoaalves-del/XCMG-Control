/* Native OOXML hyperlinks for internal worksheet locations; no formulas or external relationships. */
(function(global){
 'use strict';
 const escapeXml=s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
 function addInternalLinks(xml,links){
   if(!links.length)return xml;
   const tags=links.map(({ref,location,label})=>{
     if(!/^[A-Z]{1,3}[1-9]\d*$/.test(ref)||!/^'(FOTOS|ENTREGAS DE EPI)'!A[1-9]\d*$/.test(location))throw Error('Endereço interno de foto inválido.');
     return '<hyperlink ref="'+escapeXml(ref)+'" location="'+escapeXml(location)+'" display="'+escapeXml(label)+'"/>';
   }).join('');
   if(/<hyperlinks(?:\s[^>]*)?>/.test(xml)){
     if(!xml.includes('</hyperlinks>'))throw Error('Bloco de links Excel inválido.');
     return xml.replace('</hyperlinks>',tags+'</hyperlinks>');
   }
   // OOXML worksheet sequence: hyperlinks precedes print options, margins, drawings and tables.
   const marker=/<(?:printOptions|pageMargins|pageSetup|headerFooter|rowBreaks|colBreaks|customProperties|cellWatches|ignoredErrors|smartTags|drawing|legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)(?:\s|\/?>)|<\/worksheet>/;
   const match=marker.exec(xml);
   if(!match)throw Error('Estrutura da planilha Excel inválida.');
   return xml.slice(0,match.index)+'<hyperlinks>'+tags+'</hyperlinks>'+xml.slice(match.index);
 }
 global.XCMGEpiNativeLinks=async function(buffer,links){
   if(!links.main.length&&!links.photos.length)return buffer;
   if(!global.XCMGZip)throw Error('Biblioteca local de links Excel indisponível. Reabra o aplicativo atualizado.');
   const zip=await global.XCMGZip.loadAsync(buffer);
   for(const [path,entries] of [['xl/worksheets/sheet1.xml',links.main],['xl/worksheets/sheet2.xml',links.photos]]){
     if(!entries.length)continue;
     const file=zip.file(path);
     if(!file)throw Error('Aba de fotos Excel não localizada.');
     zip.file(path,addInternalLinks(await file.async('string'),entries));
   }
   return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
 };
})(typeof window!=='undefined'?window:globalThis);
