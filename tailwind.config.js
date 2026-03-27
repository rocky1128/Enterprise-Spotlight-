/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EEFBF3',
          100: '#D6F5E2',
          200: '#B0EAC9',
          300: '#7DDAA8',
          400: '#47C582',
          500: '#34C759',
          600: '#1EA347',
          700: '#1A833B',
          800: '#196732',
          900: '#17552B',
          DEFAULT: '#34C759',
        },
        surface: {
          50: '#FAFAF9',
          100: '#F5F4F2',
          200: '#ECEAE6',
          300: '#DDD9D3',
          400: '#C4BEB5',
          500: '#A9A197',
          DEFAULT: '#F5F4F2',
        },
        ink: {
          900: '#1A1A2E',
          800: '#2F313F',
          700: '#474A5A',
          600: '#5F6275',
          500: '#8E8E93',
          400: '#A8A8AD',
          300: '#C7C7CC',
          200: '#E5E5EA',
          100: '#F2F2F7',
          DEFAULT: '#1A1A2E',
        },
        accent: {
          orange: '#F59E0B',
          'orange-light': '#FEF3C7',
          red: '#EF4444',
          'red-light': '#FEF2F2',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      fontSize: {
        '2xs': ['0.6875rem', { lineHeight: '1rem' }],        // 11px
        xs: ['0.75rem', { lineHeight: '1.125rem' }],          // 12px
        sm: ['0.8125rem', { lineHeight: '1.25rem' }],         // 13px
        base: ['0.875rem', { lineHeight: '1.375rem' }],       // 14px
        md: ['0.9375rem', { lineHeight: '1.5rem' }],          // 15px
        lg: ['1.0625rem', { lineHeight: '1.625rem' }],        // 17px
        xl: ['1.25rem', { lineHeight: '1.75rem' }],           // 20px
        '2xl': ['1.5rem', { lineHeight: '2rem' }],            // 24px
        '3xl': ['1.875rem', { lineHeight: '2.25rem' }],       // 30px
        '4xl': ['2.25rem', { lineHeight: '2.5rem' }],         // 36px
        '5xl': ['3rem', { lineHeight: '3.25rem' }],           // 48px
      },
      borderRadius: {
        '2xl': '16px',
        '3xl': '20px',
        '4xl': '24px',
      },
      boxShadow: {
        'card': '0 1px 3px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02)',
        'card-hover': '0 4px 12px rgba(0, 0, 0, 0.06), 0 1px 3px rgba(0, 0, 0, 0.04)',
        'card-active': '0 8px 24px rgba(0, 0, 0, 0.08), 0 2px 6px rgba(0, 0, 0, 0.04)',
        'float': '0 8px 30px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.04)',
        'btn': '0 1px 2px rgba(0, 0, 0, 0.05)',
        'btn-green': '0 1px 3px rgba(52, 199, 89, 0.3), 0 1px 2px rgba(52, 199, 89, 0.15)',
        'input-focus': '0 0 0 3px rgba(52, 199, 89, 0.15)',
        'nav': '0 -1px 3px rgba(0, 0, 0, 0.04)',
        'header': '0 1px 3px rgba(0, 0, 0, 0.03)',
      },
      animation: {
        'toast-in': 'toast-in 300ms cubic-bezier(0.16, 1, 0.3, 1)',
        'fade-in': 'fade-in 200ms ease-out',
        'slide-up': 'slide-up 300ms cubic-bezier(0.16, 1, 0.3, 1)',
        'scale-in': 'scale-in 200ms cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(-8px) scale(0.96)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.95)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
      },
      transitionTimingFunction: {
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
};
