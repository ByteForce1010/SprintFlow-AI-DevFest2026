/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0C0D1E',
        'canvas-end': '#141532',
        sidebar: '#10122A',
        card: '#171936',
        border: '#262952',
        'border-subtle': '#25284D',
      },
      boxShadow: {
        glow: '0 0 28px rgba(99, 102, 241, 0.18)',
        'glow-amber': '0 0 24px rgba(245, 158, 11, 0.25)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
