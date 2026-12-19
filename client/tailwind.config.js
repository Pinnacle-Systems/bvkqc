/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{html,js,jsx}"],
  theme: {
    fontFamily: {
      'times': ['Times-Roman', 'serif'],
      'times-bold': ['Times-Bold', 'serif'],
    },
   
    extend: {
      // touch:... applies on touch screens (iPad) only; desktops keep the compact sizes.
      screens: {
        touch: { raw: "(pointer: coarse)" },
      },
    },
  },
  plugins: [],
    
}
