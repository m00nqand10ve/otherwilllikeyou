/** Fail closed on old project identifiers, local paths, or external asset URLs in this module. */
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,relative} from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
// Encoded patterns avoid putting the forbidden source identifier into the published checker itself.
const oldName=String.fromCharCode(116,111,110,103,108,117),oldLabel=String.fromCodePoint(0x901a,0x65c5);
const localName=String.fromCodePoint(0x89e3,0x51b3,0x5185,0x5206,0x6ccc,0x5931,0x8c03);
const userFolder=String.fromCharCode(47,85,115,101,114,115,47);
const forbidden=new RegExp(oldName+'|'+oldLabel+'|'+localName+'|(?:^|[\\s"\\x27])[A-Z]:[/\\\\]|'+userFolder,'im');
const failures=[];let files=0,models=0;
function check(text,path){if(forbidden.test(text))failures.push(path+' contains a forbidden identifier or local path');}
function walk(dir){
  for(const name of readdirSync(dir)){
    if(['node_modules','.git','.local'].includes(name))continue;
    const path=join(dir,name),rel=relative(root,path);
    if(statSync(path).isDirectory()){walk(path);continue;}
    if(!/\.(?:js|mjs|cjs|ts|json|md|html|css|txt)$/.test(name)&&name!=='LICENSE')continue;
    files++;const text=readFileSync(path,'utf8');
    if(name.endsWith('.asset.js')){
      const withoutData=text.replace(/"([A-Za-z0-9+/=]+)"/g,(match,encoded)=>{
        if(encoded.length<1000)return match;
        const bytes=Buffer.from(encoded,'base64');
        if(bytes.toString('ascii',0,4)!=='glTF'){failures.push(rel+' has unsupported encoded data');return '"data"';}
        const length=bytes.readUInt32LE(12),metadata=bytes.subarray(20,20+length).toString('utf8');
        check(metadata,rel+' GLB metadata');
        const gltf=JSON.parse(metadata);
        if(gltf.images?.some(image=>image.uri))failures.push(rel+' has external/unembedded image data');
        check(bytes.subarray(20+length).toString('utf8'),rel+' embedded binary metadata');models++;
        return '"embedded-model"';
      });
      check(withoutData,rel);
    }else check(text,rel);
    if(!name.endsWith('.asset.js')&&/gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text))failures.push(rel+' contains credential-shaped text');
  }
}
walk(root);
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
else console.log(`Public-content check passed: ${files} text files, ${models} embedded models; no forbidden identifiers or local paths.`);
