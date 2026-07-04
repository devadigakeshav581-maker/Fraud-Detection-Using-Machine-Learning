import { defineConfig } from 'vite';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig({
  plugins: [
    visualizer({
      open: true, // Automatically open the report in your default browser
      filename: 'stats.html', // Name of the generated file
      gzipSize: true, // Show gzipped sizes
      brotliSize: true, // Show brotli sizes
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // Split specific large libraries into their own individual chunks
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('chart.js')) {
              return 'chartjs';
            }
            if (id.includes('html2pdf.js')) {
              return 'html2pdf';
            }
            return 'vendor';
          }
        },
        // Optional: Ensures assets like CSS are also named consistently
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
      },
    },
    // If your code is still slightly over 500kB but intentional, 
    // you can increase the warning threshold here (value in kB).
    chunkSizeWarningLimit: 1000,
  },
});