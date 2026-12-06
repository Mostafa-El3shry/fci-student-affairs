/** Sky-glass theme. Tokens are CSS variables (src/styles/theme.css) so Tailwind and the component layer share one source. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        blue: { DEFAULT: 'var(--blue)' },
        pink: { DEFAULT: 'var(--pink)' },
        ok: 'var(--ok)',
        warn: 'var(--warn)',
        err: 'var(--err)',
        t2: 'var(--t2)',
        glass: 'var(--glass)',
        sky: { top: '#0B4F78', mid: '#1479A6', bottom: '#4AA6C8' },
      },
      borderColor: { glass: 'var(--bd)' },
      borderRadius: { glass: '26px', frame: '36px' },
      boxShadow: { glass: 'var(--sh)', pink: '0 0 28px rgba(232,38,127,.55)' },
      fontFamily: {
        sans: ['Inter', 'Cairo', 'system-ui', 'sans-serif'],
        ar: ['Cairo', 'Inter', 'system-ui', 'sans-serif'],
      },
      fontSize: { t12: '12px', t14: '14px', t16: '16px', t20: ['20px', '1.3'], t28: ['28px', '1.2'], t56: ['56px', '1.05'] },
      backgroundImage: {
        sky: 'linear-gradient(180deg,#0B4F78 0%,#1479A6 55%,#4AA6C8 100%)',
      },
    },
  },
  corePlugins: { preflight: true },
  plugins: [],
}
