import React from 'react';
import { ConfigProvider } from 'antd';
import StyledComponentsRegistry from '@/lib/AntdRegistry';
import themeConfig from '@/theme/themeConfig';
import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Cyber Forensics & Monitor',
  description: 'Unified Infrastructure Monitoring and Forensics Platform',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <StyledComponentsRegistry>
          <ConfigProvider theme={themeConfig}>
            {children}
          </ConfigProvider>
        </StyledComponentsRegistry>
      </body>
    </html>
  );
}
