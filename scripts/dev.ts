// Run the Confessor locally against the gateway stand-in, on any OS:  npm run dev   (PORT=8090 npm run dev)
process.env.SIN_MOCK = '1';
process.env.SIN_DATA_DIR ??= './data/dev';
process.env.PUBLIC_URL ??= `http://localhost:${process.env.PORT ?? 8080}`;
const { start } = await import('../src/confessor/server.ts');
start();
