'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Layout, Menu, Input, Avatar, Badge, Typography, Space } from 'antd';
import {
    DesktopOutlined,
    PieChartOutlined,
    FileSearchOutlined,
    TeamOutlined,
    UserOutlined,
    BellOutlined,
    SearchOutlined,
    GlobalOutlined,
    HddOutlined,
    SettingOutlined,
    SafetyCertificateOutlined,
    FileTextOutlined,
    AuditOutlined
} from '@ant-design/icons';

const { Header, Content, Footer, Sider } = Layout;
const { Title } = Typography;

type MenuItem = {
    key: string;
    icon: React.ReactNode;
    label: string;
    children?: MenuItem[];
};

function getItem(
    label: string,
    key: string,
    icon?: React.ReactNode,
    children?: MenuItem[],
): MenuItem {
    return {
        key,
        icon,
        children,
        label,
    } as MenuItem;
}

const items: MenuItem[] = [
    getItem('Dashboard', '1', <PieChartOutlined />),
    getItem('Inventory', '2', <DesktopOutlined />),
    getItem('Network', '3', <GlobalOutlined />),
    getItem('Forensics', '4', <FileSearchOutlined />, [
        getItem('Cases', '4-1', undefined),
        getItem('Evidence', '4-2', undefined),
        getItem('Acquisition', '4-3', undefined),
        getItem('Tool Suite', '4-4', undefined),
    ]),
    getItem('Servers', '5', <HddOutlined />),
    getItem('SIEM Logs', '6', <FileSearchOutlined />),
    getItem('Antivirus', '7', <SafetyCertificateOutlined />),
    getItem('Reports', '8', <FileTextOutlined />),
    getItem('Compliance', '11', <AuditOutlined />),
    getItem('Admin', '10', <TeamOutlined />),
    getItem('Settings', '9', <SettingOutlined />),
];

import { useRouter, usePathname } from 'next/navigation';

const MainLayout = ({ children }: { children: React.ReactNode }) => {
    const [collapsed, setCollapsed] = useState(false);
    const [openKeys, setOpenKeys] = useState<string[]>([]);
    const router = useRouter();
    const pathname = usePathname();

    const selectedKey = useMemo(() => {
        if (pathname.startsWith('/assets')) return '2';
        if (pathname.startsWith('/network')) return '3';
        if (pathname.startsWith('/servers')) return '5';
        if (pathname.startsWith('/cases')) return '4-1';
        if (pathname.startsWith('/forensics')) return '4-2';
        if (pathname.startsWith('/tools')) return '4-4';
        if (pathname.startsWith('/siem')) return '6';
        if (pathname.startsWith('/antivirus')) return '7';
        if (pathname.startsWith('/reports')) return '8';
        if (pathname.startsWith('/compliance')) return '11';
        if (pathname.startsWith('/admin')) return '10';
        if (pathname.startsWith('/settings')) return '9';
        return '1';
    }, [pathname]);

    useEffect(() => {
        if (selectedKey.startsWith('4-')) {
            setOpenKeys(['4']);
        } else {
            setOpenKeys([]);
        }
    }, [selectedKey]);

    const pageTitle = useMemo(() => {
        if (pathname.startsWith('/assets')) return 'Asset Inventory';
        if (pathname.startsWith('/network')) return 'Network Overview';
        if (pathname.startsWith('/servers')) return 'Server Fleet';
        if (pathname.startsWith('/cases')) return 'Case Management';
        if (pathname.startsWith('/forensics')) return 'Forensics Lab';
        if (pathname.startsWith('/tools')) return 'Advanced Tools';
        if (pathname.startsWith('/siem')) return 'SIEM & Alerting';
        if (pathname.startsWith('/antivirus')) return 'Antivirus & Threat Intel';
        if (pathname.startsWith('/reports')) return 'Reports';
        if (pathname.startsWith('/compliance')) return 'Compliance';
        if (pathname.startsWith('/admin')) return 'Administration';
        if (pathname.startsWith('/settings')) return 'Settings';
        return 'Executive Dashboard';
    }, [pathname]);

    const handleMenuClick = (e: { key: string }) => {
        if (e.key === '1') router.push('/');
        if (e.key === '2') router.push('/assets');
        if (e.key === '3') router.push('/network');
        if (e.key === '4-1') router.push('/cases');
        if (e.key === '4' || e.key === '4-2' || e.key === '4-3') router.push('/forensics');
        if (e.key === '4-4') router.push('/tools');
        if (e.key === '5') router.push('/servers');
        if (e.key === '6') router.push('/siem');
        if (e.key === '7') router.push('/antivirus');
        if (e.key === '8') router.push('/reports');
        if (e.key === '11') router.push('/compliance');
        if (e.key === '9') router.push('/settings');
        if (e.key === '10') router.push('/admin');
    };

    return (
        <Layout style={{ minHeight: '100vh', background: 'transparent' }}>
            <Sider
                collapsible
                collapsed={collapsed}
                onCollapse={(value) => setCollapsed(value)}
                width={240}
                className="glass-sider"
                trigger={null}
            >
                <div style={{
                    padding: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderBottom: '1px solid var(--glass-border)',
                    marginBottom: '10px'
                }}>
                    <div style={{
                        width: '32px',
                        height: '32px',
                        background: 'linear-gradient(135deg, #0969da 0%, #218bff 100%)',
                        borderRadius: '8px',
                        marginRight: collapsed ? 0 : '12px',
                        boxShadow: '0 0 15px rgba(9, 105, 218, 0.4)'
                    }} />
                    {!collapsed && (
                        <span style={{
                            color: 'var(--color-text-primary, #1f2328)',
                            fontWeight: 700,
                            fontSize: '18px',
                            letterSpacing: '-0.03em',
                        }}>
                            CyberGuard
                        </span>
                    )}
                </div>
                <Menu
                    theme="light"
                    selectedKeys={[selectedKey]}
                    openKeys={collapsed ? [] : openKeys}
                    onOpenChange={(keys) => setOpenKeys(keys as string[])}
                    mode="inline"
                    items={items}
                    onClick={handleMenuClick}
                    style={{ background: 'transparent', borderRight: 0 }}
                />
            </Sider>
            <Layout style={{ background: 'transparent' }}>
                <Header className="glass-header" style={{ padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: 64 }}>
                    <Space size="middle">
                        <Title level={4} style={{ margin: 0, fontWeight: 600 }}>{pageTitle}</Title>
                    </Space>

                    <Space size="large">
                        <Input
                            placeholder="Search assets, IP, evidence..."
                            prefix={<SearchOutlined style={{ color: '#656d76' }} />}
                            style={{
                                width: 350,
                                background: 'rgba(255, 255, 255, 0.7)',
                                borderColor: '#d0d7de',
                                borderRadius: '6px'
                            }}
                            variant="filled"
                        />
                        <Badge count={5} dot color="#f78166">
                            <BellOutlined style={{ fontSize: '20px', color: '#8b949e', cursor: 'pointer' }} />
                        </Badge>
                        <Avatar
                            style={{
                                background: 'linear-gradient(135deg, #238636 0%, #3fb950 100%)',
                                cursor: 'pointer'
                            }}
                            icon={<UserOutlined />}
                        />
                    </Space>
                </Header>
                <Content style={{ margin: '0', padding: '24px', overflowY: 'auto' }}>
                    {children}
                </Content>
            </Layout>
        </Layout>
    );
};

export default MainLayout;
