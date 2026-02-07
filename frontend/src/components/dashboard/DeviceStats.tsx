'use client';

import React from 'react';
import { Card, Progress, Row, Col, Typography } from 'antd';

const { Text } = Typography;

interface StatItem {
    name: string;
    value: number;
    volume?: string;
    status?: string;
}

const DeviceStats = ({ title, data, type = 'cpu' }: { title: string, data: StatItem[], type?: 'cpu' | 'disk' | 'memory' }) => {
    return (
        <Card title={title} bordered={false} bodyStyle={{ padding: '16px 24px' }}>
            {data.length === 0 ? (
                <Text type="secondary">No telemetry available yet.</Text>
            ) : (
                data.map((item, idx) => (
                    <Row key={idx} align="middle" gutter={16} style={{ marginBottom: 12 }}>
                        <Col span={8}>
                            <Text ellipsis style={{ width: '100%' }}>{item.name}</Text>
                            {type === 'disk' && <div style={{ fontSize: 10, color: '#8b949e' }}>{item.volume}</div>}
                        </Col>
                        <Col span={12}>
                            {(type === 'cpu' || type === 'memory') ? (
                                <Progress
                                    percent={item.value}
                                    status={item.value > 90 ? 'exception' : 'normal'}
                                    strokeColor={item.value > 80 ? '#f5222d' : item.value > 60 ? '#faad14' : '#52c41a'}
                                    showInfo={false}
                                />
                            ) : (
                                <Progress
                                    percent={item.value}
                                    steps={10}
                                    strokeColor={item.value > 90 ? '#f5222d' : item.value > 70 ? '#faad14' : '#52c41a'}
                                    showInfo={false}
                                />
                            )}
                        </Col>
                        <Col span={4} style={{ textAlign: 'right' }}>
                            <Text strong type={item.value > 90 ? 'danger' : undefined}>{item.value}%</Text>
                        </Col>
                    </Row>
                ))
            )}
        </Card>
    );
};

export default DeviceStats;
