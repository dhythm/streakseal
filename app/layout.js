import './globals.css';

export const metadata = { title: 'つづけるカプセル' };
export const viewport = { themeColor: '#F7F6F3' };

export default function RootLayout({ children }) {
  return <html lang="ja"><body>{children}</body></html>;
}
