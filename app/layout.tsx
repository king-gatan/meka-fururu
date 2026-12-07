import type { Metadata } from 'next';
import './globals.css';
import ChatbotWidget from '@/components/ChatbotWidget';

export const metadata: Metadata = {
  title: 'MEKA-FURURU',
  description: '개인 일상 기록 및 가계부 통합 허브',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased bg-[#f5f6f8] text-slate-900">
        {children}
        <ChatbotWidget />
      </body>
    </html>
  );
}