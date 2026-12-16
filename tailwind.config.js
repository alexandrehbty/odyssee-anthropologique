/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        './index.html',
        './pages/**/*.html',
        './src/js/**/*.js',
    ],
    theme: {
        extend: {
            fontFamily: {
                display: ['Playfair Display', 'Georgia', 'serif'],
                serif: ['Playfair Display', 'Georgia', 'serif'],
                sans: ['Inter', 'system-ui', 'sans-serif'],
            },
            colors: {
                abyss: '#020617',
            },
        },
    },
    plugins: [],
};
