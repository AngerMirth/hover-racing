export default { build: { lib: { entry: 'src/app/main.ts', formats: ['es'], fileName: () => 'app.js' }, outDir: 'dist', minify: true }, define: { 'process.env.NODE_ENV': '"production"' } };
