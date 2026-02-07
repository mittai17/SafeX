'use client';

import React from 'react';
import { Card, List, Typography, Space } from 'antd';
import { AlertOutlined } from '@ant-design/icons';

const { Text } = Typography;

const getSeverityColor = (sev: string) => {
    switch (sev.toLowerCase()) {
        case 'critical': return '#f5222d';
        case 'attention': return '#faad14';
        case 'trouble': return '#fa8c16';
        case 'service down': return '#722ed1';
        default: return '#52c41a';
    }
};

const RecentAlarmsList = ({ data }: { data: any[] }) => {
    return (
        <Card title="Recent Alarms" variant="borderless" styles={{ body: { padding: '0 12px' } }}>
            <List
                itemLayout="horizontal"
                dataSource={data}
                locale={{ emptyText: 'No recent alarms yet.' }}
                renderItem={(item) => (
                    <List.Item>
                        <List.Item.Meta
                            avatar={<AlertOutlined style={{ fontSize: '20px', color: getSeverityColor(item.severity), marginTop: '8px' }} />}
                            title={<span style={{ fontWeight: 600 }}>{item.rule_name || item.source}</span>}
                            description={
                                <Space orientation="vertical" size={0}>
                                    <Text type="secondary" style={{ fontSize: '12px' }}>{item.description || item.message}</Text>
                                    <Text type="secondary" style={{ fontSize: '11px', opacity: 0.7 }}>
                                        {item.created_at ? new Date(item.created_at).toLocaleString() : item.time}
                                    </Text>
                                </Space>
                            }
                        />
                    </List.Item>
                )}
            />
        </Card>
    );
};

export default RecentAlarmsList;
