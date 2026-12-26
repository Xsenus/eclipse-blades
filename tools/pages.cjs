'use strict';
// node tools/pages.cjs                 — check the committed HEAD, entirely offline
// node tools/pages.cjs --publish <SHA> — append that exact main snapshot to gh-pages
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const url='https://xsenus.github.io/eclipse-blades/';
const sha=data=>createHash('sha256').update(data).digest('hex');
const env={...process.env,GIT_OPTIONAL_LOCKS:'0',GIT_NO_REPLACE_OBJECTS:'1',GIT_NO_LAZY_FETCH:'1'};
const run=(args,input,options=env)=>execFileSync('git',args,{cwd:root,env:options,input,maxBuffer:128*1024*1024});
const git=(...args)=>run(args).toString().trim();
function check(ok,message) {
  if (!ok) throw Error(message);
}

// Copy existing tree entries verbatim. No checkout, user index or clean/smudge filters.
const entries=(args,options)=>run(['ls-tree','-z',...args],undefined,options).toString().split('\0').slice(0,-1);
const name=line=>line.slice(line.indexOf('\t')+1);
function build(head,options) {
  const html=run(['cat-file','blob',head+':index.html'],undefined,options).toString();
  const scripts=[...html.matchAll(/<script\b[^>]*?src=["'](?:\.\/)?([^"']+)["']/g)].map(m=>m[1]);
  check(new Set(scripts).size===scripts.length && scripts.includes('app.js') && scripts.includes('offline.js') &&
    scripts.every(s=>/^[\w-]+\.js$/.test(s) && s!=='offline-sw.js'),
    'Проверьте список скриптов в index.html. Разрешены только игровые скрипты из корня.');
  const base=['index.html','style.css','manifest.webmanifest',...scripts];
  const services=['offline-sw.js','offline.json','assets/CREDITS.md','assets/OFL-inter.txt','assets/OFL-russoone.txt'];
  const paths=[...base,'assets','offline-sw.js','offline.json'];
  const marker=run(['hash-object','-w','--stdin'],'',options).toString().trim();
  const site=[...entries([head,'--',...paths],options),'100644 blob '+marker+'\t.nojekyll'];
  const tree=run(['mktree','-z'],site.join('\0')+'\0',options).toString().trim();
  const exported=entries(['-r',tree],options);
  const source=entries(['-r',head,'--',...paths],options);
  check(exported[0]===site.at(-1) && exported.slice(1).join('\0')===source.join('\0'),
    'Экспорт отличается от файлов HEAD');
  const files=[],required=new Set([...base,...services]);
  let manifest;
  for (const line of exported) {
    const file=name(line);
    check(line.startsWith('100644 blob '),'Ожидался обычный файл: '+file);
    const data=run(['cat-file','blob',tree+':'+file],undefined,options);
    const hash=sha(data);
    if (file==='.nojekyll') {
      check(!data.length,'Маркер .nojekyll должен быть пустым');
      console.log('SHA-256',file,hash);
      continue;
    }
    check(data.length>0,'Пустой файл: '+file);
    required.delete(file);
    if (services.includes(file)) {
      if (file==='offline.json') manifest=data;
      console.log('SHA-256',file,hash);
      continue;
    }
    check(base.includes(file) || (/^assets\/[\w./-]+\.(webp|mp3|png|ttf|woff2?)$/i.test(file) && !file.includes('..')),
      'Неизвестный файл в экспорте: '+file);
    files.push({url:file,bytes:data.length,hash});
  }
  check(!required.size,'Нет обязательных файлов: '+[...required].join(', '));
  // Same ordered records and serialization as tools/offline.cjs.
  const version=sha(JSON.stringify(files));
  const bytes=files.reduce((n,f)=>n+f.bytes,0);
  check(manifest.equals(Buffer.from(JSON.stringify({version,bytes,files},null,2)+'\n')),
    'offline.json не соответствует HEAD. Запустите node tools/offline.cjs и сохраните обновление в Git.');
  console.log('Проверено файлов:',exported.length,'из них в offline.json:',files.length,'байт:',bytes);
  console.log('Версия offline.json:',version);
  console.log('Дерево Pages:',tree);
  return tree;
}

function main(args) {
  const head=git('rev-parse','--verify','HEAD');
  console.log('HEAD:',head);
  if (!args.length) {
    // Keep even the temporary tree and .nojekyll blob out of the user's object database.
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'eclipse-pages-'));
    try {
      const objects=git('rev-parse','--path-format=absolute','--git-path','objects');
      build(head,{...env,GIT_OBJECT_DIRECTORY:temp,GIT_ALTERNATE_OBJECT_DIRECTORIES:objects});
      console.log('Сухой прогон завершён. Коммит и отправка не выполнялись. Целевой сайт:',url);
    } finally {fs.rmSync(temp,{recursive:true,force:true});}
    return;
  }
  check(args.length===2 && args[0]==='--publish' && args[1]===head,
    'Для публикации нужен --publish и полный SHA текущего HEAD.');
  function cleanMain() {
    check(git('branch','--show-current')==='main' && git('rev-parse','HEAD')===head,
      'Публикация разрешена только из main с указанным SHA.');
    check(!git('status','--porcelain','--untracked-files=all'),'Рабочее дерево должно быть чистым.');
  }
  cleanMain();
  git('fetch','--no-tags','origin','refs/heads/main:refs/remotes/origin/main',
    'refs/heads/gh-pages:refs/remotes/origin/gh-pages');
  check(git('rev-parse','refs/remotes/origin/main')===head,'HEAD отличается от origin/main.');
  const parent=git('rev-parse','refs/remotes/origin/gh-pages');
  const tree=build(head,env);
  cleanMain();
  check(git('rev-parse','refs/remotes/origin/main')===head &&
    git('rev-parse','refs/remotes/origin/gh-pages')===parent,'Удалённые ссылки изменились во время проверки.');
  const commit=git('commit-tree',tree,'-p',parent,'-m','Обновить игру на Pages из main '+head);
  git('push','--no-follow-tags','origin',commit+':refs/heads/gh-pages');
  console.log('В gh-pages отправлен коммит',commit);
  console.log('Проверьте сайт после завершения сборки GitHub Pages:',url);
}
try {main(process.argv.slice(2));}
catch (error) {console.error(error.message);process.exitCode=1;}
