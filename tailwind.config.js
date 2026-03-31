/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#FEF3F2',
          100: '#FEE4E2',
          200: '#FECDCA',
          300: '#FDA29B',
          400: '#F97066',
          500: '#D92D20',
          600: '#B42318',
          700: '#912018',
          800: '#7A271A',
          900: '#55160C',
          DEFAULT: '#B42318',
        },
        surface: {
          50: '#FFFFFF',
          100: '#F8FAFC',
          200: '#EEF2F6',
          300: '#E2E8F0',
          400: '#CBD5E1',
          500: '#94A3B8',
          DEFAULT: '#F8FAFC',
        },
        ink: {
          900: '#111827',
          800: '#1F2937',
          700: '#374151',
          600: '#4B5563',
          500: '#6B7280',
          400: '#9CA3AF',
          300: '#D1D5DB',
          200: '#E5E7EB',
          100: '#F3F4F6',
          DEFAULT: '#111827',
        },
        accent: {
          orange: '#B45309',
          'orange-light': '#FFFBEB',
          red: '#B42318',
          'red-light': '#FEF3F2',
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
        'card': '0 1px 3px rgba(15, 23, 42, 0.05), 0 1px 2px rgba(15, 23, 42, 0.03)',
        'card-hover': '0 8px 24px rgba(15, 23, 42, 0.06), 0 2px 6px rgba(15, 23, 42, 0.04)',
        'card-active': '0 12px 32px rgba(15, 23, 42, 0.08), 0 4px 10px rgba(15, 23, 42, 0.05)',
        'float': '0 12px 32px rgba(15, 23, 42, 0.12), 0 4px 10px rgba(15, 23, 42, 0.05)',
        'btn': '0 1px 2px rgba(15, 23, 42, 0.08)',
        'btn-green': '0 8px 20px rgba(180, 35, 24, 0.18), 0 2px 6px rgba(180, 35, 24, 0.12)',
        'input-focus': '0 0 0 3px rgba(180, 35, 24, 0.12)',
        'nav': '0 -1px 3px rgba(15, 23, 42, 0.06)',
        'header': '0 1px 3px rgba(15, 23, 42, 0.04)',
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
