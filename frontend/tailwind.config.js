/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#0B1120",
          900: "#111C32",
          800: "#182745",
          700: "#22345B",
        },
        brand: {
          blue: "#2563EB",
          cyan: "#38BDF8",
        },
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', '"Cairo"', '"Inter"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
