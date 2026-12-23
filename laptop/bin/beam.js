#!/usr/bin/env node
import { main } from '../src/cli.ts';

main(process.argv.slice(2)).catch((error) => {
  console.error(`\n  ${error?.message ?? error}\n`);
  process.exit(1);
});
