/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/layouts/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#fff8ef',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f28c28',
          600: '#e47716',
          700: '#c96512',
          800: '#a94f10',
          900: '#873d0c',
        },
        mauve: {
          50: '#fbf7fc',
          100: '#f7f0fa',
          200: '#eadcf0',
          300: '#dcc5e5',
          400: '#c6a4d3',
          500: '#a984b8',
          600: '#8b6898',
          700: '#72547d',
          800: '#5b4364',
          900: '#45334d',
        },
        danger: {
          50: '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
          800: '#9a3412',
          900: '#7c2d12',
        },
        success: {
          500: '#10b981',
          600: '#059669',
        },
        warning: {
          500: '#f59e0b',
          600: '#d97706',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 24px 80px rgba(81, 55, 91, 0.08)',
        glow: '0 20px 60px rgba(139, 104, 152, 0.14)',
        'card-hover': '0 32px 120px rgba(139, 104, 152, 0.16)',
        'xl-glow': '0 40px 200px rgba(139, 104, 152, 0.18)',
      },
      backgroundImage: {
        'hero-light': 'radial-gradient(circle at top left, rgba(234, 220, 240, 0.32), transparent 30%), radial-gradient(circle at bottom right, rgba(242, 140, 40, 0.10), transparent 28%)',
        'glass': 'rgba(255, 255, 255, 0.7)',
        'gradient-1': 'linear-gradient(135deg, rgba(234, 220, 240, 0.1) 0%, rgba(242, 140, 40, 0.1) 100%)',
        'gradient-2': 'linear-gradient(135deg, rgba(249, 115, 22, 0.05) 0%, rgba(234, 220, 240, 0.05) 100%)',
      },
      animation: {
        'bounce-slow': 'bounce 2s infinite',
        'pulse-slow': 'pulse 3s infinite',
        'fade-in': 'fadeIn 0.6s ease-in-out',
        'slide-up': 'slideUp 0.5s ease-out',
        'shimmer': 'shimmer 2s infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-1000px 0' },
          '100%': { backgroundPosition: '1000px 0' },
        },
      },
    },
  },
  plugins: [],
}
