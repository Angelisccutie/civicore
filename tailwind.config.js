export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    screens: { sm: '640px', md: '761px', lg: '1024px', xl: '1280px' },
    extend: {
      fontFamily: { sans: ['Geist', 'sans-serif'], display: ['Special Elite', 'serif'] },
      colors: { wandor: { dark: '#0a0a0a', text: '#1a1a1a', muted: '#767676', prompt: '#905831' } },
    },
  },
};
