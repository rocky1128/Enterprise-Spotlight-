/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          green: '#34C759',
          'green-hover': '#2AA84A',
          'green-light': '#E8F9ED',
          dark: '#1A1A2E',
          'dark-secondary': '#2F313F',
          muted: '#8E8E93',
          orange: '#FF9500',
          danger: '#FF3B30',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '16px',
        '3xl': '20px',
        '4xl': '24px',
      },
    },
  },
  plugins: [],
};
