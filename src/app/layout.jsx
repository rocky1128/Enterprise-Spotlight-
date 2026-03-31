import './globals.css';
import { CartProvider } from '../context/CartContext';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { ThemeProvider } from '../context/ThemeContext';
import { SoldOutProvider } from '../context/SoldOutContext';
import Header from '../components/Header';
import BottomNav from '../components/BottomNav';
import Footer from '../components/Footer';

export const metadata = {
  title: "Komis Kenkey | Order Online",
  description: "Order delicious kenkey and grilled proteins from Komis Kenkey. Fast delivery in Accra, easy mobile money payment.",
  keywords: 'kenkey, grilled chicken, fish, Ghana food delivery, Accra restaurant, mobile money, MoMo',
  icons: {
    icon: [
      { url: '/favicon-komis.png', type: 'image/png' },
      { url: '/images/komis.png', type: 'image/png' },
    ],
    shortcut: '/favicon-komis.png',
    apple: '/images/komis.png',
  },
  openGraph: {
    title: 'Komis Kenkey | Order Online',
    description: 'Fresh kenkey, grilled proteins, delivered fast in Accra.',
    type: 'website',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#FFFFFF" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <link rel="icon" href="/favicon-komis.png" type="image/png" />
        <link rel="shortcut icon" href="/favicon-komis.png" type="image/png" />
        <link rel="apple-touch-icon" href="/images/komis.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="min-h-screen flex flex-col overflow-x-hidden">
        <ThemeProvider>
          <AuthProvider>
            <SoldOutProvider>
              <CartProvider>
                <ToastProvider>
                  <Header />
                  <main className="flex-1 overflow-x-hidden pb-20 md:pb-0">
                    {children}
                  </main>
                  <Footer />
                  <BottomNav />
                </ToastProvider>
              </CartProvider>
            </SoldOutProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
