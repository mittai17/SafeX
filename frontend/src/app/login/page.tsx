
'use client';

import React, { useState } from 'react';
import { Layout, Card, Input, Button, Form, Typography, Space, Divider, message } from 'antd';
import { LockOutlined, UserOutlined, SafetyCertificateOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';

const { Title, Text, Paragraph } = Typography;

export default function LoginPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(false);

    const onFinish = async (values: any) => {
        setLoading(true);
        try {
            const formData = new URLSearchParams();
            formData.append('username', values.email); // FastAPI OAuth2 expects username
            formData.append('password', values.password);

            // Our custom endpoint expects JSON though based on auth.py
            // Let's check auth.py: class LoginRequest(BaseModel): email: str, password: str
            // So JSON is correct.

            const res = await fetch('http://localhost:8000/api/v1/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: values.email, password: values.password })
            });

            if (res.ok) {
                const data = await res.json();
                localStorage.setItem('token', data.access_token);
                message.success('Login successful');
                router.push('/');
            } else {
                message.error('Invalid credentials');
            }
        } catch (e) {
            message.error('Login failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Layout style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'linear-gradient(135deg, #0d1117 0%, #161b22 50%, #0d1117 100%)'
        }}>
            <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
                <div style={{
                    position: 'absolute',
                    top: '10%',
                    left: '10%',
                    width: '400px',
                    height: '400px',
                    background: 'radial-gradient(circle, rgba(88,166,255,0.1) 0%, transparent 70%)',
                    borderRadius: '50%',
                    filter: 'blur(60px)'
                }} />
                <div style={{
                    position: 'absolute',
                    bottom: '20%',
                    right: '15%',
                    width: '300px',
                    height: '300px',
                    background: 'radial-gradient(circle, rgba(56,139,253,0.08) 0%, transparent 70%)',
                    borderRadius: '50%',
                    filter: 'blur(40px)'
                }} />
            </div>

            <Card
                style={{
                    width: 420,
                    background: 'rgba(22, 27, 34, 0.8)',
                    backdropFilter: 'blur(20px)',
                    border: '1px solid rgba(48, 54, 61, 0.8)',
                    borderRadius: '16px',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
                }}
                bodyStyle={{ padding: '40px' }}
            >
                <Space direction="vertical" style={{ width: '100%', textAlign: 'center' }} size="large">
                    <div style={{
                        width: '64px',
                        height: '64px',
                        margin: '0 auto',
                        background: 'linear-gradient(135deg, #58a6ff 0%, #1f6feb 100%)',
                        borderRadius: '16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 0 30px rgba(88, 166, 255, 0.4)'
                    }}>
                        <SafetyCertificateOutlined style={{ fontSize: 32, color: 'white' }} />
                    </div>

                    <div>
                        <Title level={2} style={{ color: '#f0f6fc', margin: 0, fontWeight: 700 }}>
                            CyberGuard
                        </Title>
                        <Text style={{ color: '#8b949e' }}>
                            Unified Forensics & Monitoring Platform
                        </Text>
                    </div>

                    <Divider style={{ borderColor: '#30363d', margin: '16px 0' }} />

                    <Form
                        name="login"
                        onFinish={onFinish}
                        layout="vertical"
                        style={{ textAlign: 'left' }}
                    >
                        <Form.Item
                            name="email"
                            rules={[{ required: true, message: 'Please input your email!' }]}
                        >
                            <Input
                                prefix={<UserOutlined style={{ color: '#8b949e' }} />}
                                placeholder="Email address"
                                size="large"
                                style={{
                                    background: 'rgba(13, 17, 23, 0.6)',
                                    borderColor: '#30363d',
                                    color: '#f0f6fc',
                                    borderRadius: '8px'
                                }}
                            />
                        </Form.Item>

                        <Form.Item
                            name="password"
                            rules={[{ required: true, message: 'Please input your password!' }]}
                        >
                            <Input.Password
                                prefix={<LockOutlined style={{ color: '#8b949e' }} />}
                                placeholder="Password"
                                size="large"
                                style={{
                                    background: 'rgba(13, 17, 23, 0.6)',
                                    borderColor: '#30363d',
                                    color: '#f0f6fc',
                                    borderRadius: '8px'
                                }}
                            />
                        </Form.Item>

                        <Form.Item style={{ marginBottom: 8 }}>
                            <Button
                                type="primary"
                                htmlType="submit"
                                loading={loading}
                                block
                                size="large"
                                style={{
                                    background: 'linear-gradient(135deg, #238636 0%, #2ea043 100%)',
                                    border: 'none',
                                    borderRadius: '8px',
                                    height: '48px',
                                    fontWeight: 600,
                                    boxShadow: '0 4px 14px rgba(35, 134, 54, 0.4)'
                                }}
                            >
                                Sign In
                            </Button>
                        </Form.Item>
                    </Form>

                    <Text style={{ color: '#8b949e', fontSize: 12 }}>
                        Demo mode: Enter any credentials to continue
                    </Text>
                </Space>
            </Card>
        </Layout>
    );
}
