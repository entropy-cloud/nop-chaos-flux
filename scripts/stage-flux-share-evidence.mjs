const argv = process.argv.slice(2);
if (argv.length !== 4 || argv[0] !== '--input' || !argv[1] || argv[2] !== '--out' || !argv[3]) {
  process.stderr.write('no-compliant-evidence code=share-arguments\n');
  process.exitCode = 2;
} else {
  try {
    const { stageShareRun } = await import('../packages/flux-test-server/dist/reporters/share.js');
    const status = stageShareRun(argv[1], argv[3]);
    process.stdout.write(`${status}\n`);
  } catch {
    process.stderr.write('no-compliant-evidence code=share-staging\n');
    process.exitCode = 2;
  }
}
