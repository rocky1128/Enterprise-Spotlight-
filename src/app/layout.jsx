import './globals.css';
import { CartProvider } from '../context/CartContext';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import Header from '../components/Header';
import BottomNav from '../components/BottomNav';
import Footer from '../components/Footer';

export const metadata = {
  title: "Komis Kenkey | Order Online",
  description: "Order delicious kenkey and grilled proteins from Komis Kenkey. Fast delivery, easy payment.",
  keywords: 'kenkey, grilled chicken, fish, Ghana food delivery, Accra restaurant',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
        <meta name="theme-color" content="#34C759" />
      </head>
      <body className="min-h-screen">
        <AuthProvider>
          <CartProvider>
            <ToastProvider>
              <Header />
              <main className="pb-20 md:pb-0">
                {children}
              </main>
              <Footer />
              <BottomNav />
            </ToastProvider>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
