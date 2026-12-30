// Confere a versão do Node antes de carregar o servidor, que falharia com um erro difícil de entender.
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 16)) {
  console.error(`\nEste programa precisa do Node 22.16 ou mais novo (o recomendado é o 24). A versão instalada é a ${process.versions.node}.\nBaixe em https://nodejs.org\n`);
  process.exit(1);
}
// O aviso de recurso experimental do SQLite não ajuda quem usa o programa.
const { emitWarning } = process;
process.emitWarning = (warning, ...rest) => {
  if (!String(warning).includes('SQLite is an experimental feature')) emitWarning.call(process, warning, ...rest);
};
await import('./servidor.mjs');
