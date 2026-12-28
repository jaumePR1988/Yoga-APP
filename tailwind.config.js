/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        linen: {
          logo: '#E9E7DA',
          canvas: '#F6F4EC',
          ivory: '#FDFCF8',
        },
        travertine: '#EFECE2',
        sand: '#DDD7C7',
        oak: '#B89B7A',
        terracotta: {
          DEFAULT: '#B86B52',
          dark: '#96523C',
          soft: '#F3E3DC',
        },
        eucalyptus: {
          DEFAULT: '#6E8268',
          deep: '#4B5D46',
          soft: '#E8EFE6',
        },
        ochre: {
          DEFAULT: '#B98236',
          deep: '#8E6123',
          soft: '#F7EFE1',
        },
        clay: {
          DEFAULT: '#A94D42',
          soft: '#F7E6E4',
        },
        ink: {
          obsidian: '#181613',
          earth: '#5B544C',
          stone: '#6F685E',
        },
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      boxShadow: {
        warm: '0 8px 28px -10px rgba(42, 34, 24, 0.08)',
        card: '0 2px 12px -4px rgba(42, 34, 24, 0.06)',
        float: '0 12px 34px -8px rgba(42, 34, 24, 0.16)',
      },
      borderRadius: {
        phone: '48px',
      },
    },
  },
  plugins: [],
};
