// Run the Confessor locally against the gateway stand-in, on any OS:  npm run dev
process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR ??= './data/dev';
await import('../src/confessor/server.ts');
