'use client';

import React from 'react';
import { Card, List, Typography, Space, Tag } from 'antd';
import { FileTextOutlined, CloudDownloadOutlined } from '@ant-design/icons';

const { Text } = Typography;

const EvidenceList = ({ data }: { data: any[] }) => {
    return (
        <Card title="Captured Evidence" bordered={false} bodyStyle={{ padding: '0 12px' }}>
            <List
                itemLayout="horizontal"
                dataSource={data}
                locale={{ emptyText: 'No evidence captured yet.' }}
                renderItem={(item) => (
                    <List.Item
                        actions={[
                            <CloudDownloadOutlined key="download" style={{ color: '#1890ff' }} />
                        ]}
                    >
                        <List.Item.Meta
                            avatar={<FileTextOutlined style={{ fontSize: '20px', color: '#1890ff', marginTop: '8px' }} />}
                            title={
                                <Space>
                                    <span style={{ fontWeight: 600 }}>{item.file_name || item.evidence_type || item.type}</span>
                                    {item.hostname && <Tag color="blue">{item.hostname}</Tag>}
                                </Space>
                            }
                            description={
                                <Space direction="vertical" size={0}>
                                    <Text type="secondary" style={{ fontSize: '11px', opacity: 0.7 }}>
                                        {item.uploaded_at || item.timestamp ? new Date(item.uploaded_at || item.timestamp).toLocaleTimeString() : 'N/A'}
                                    </Text>
                                    <Text type="secondary" style={{ fontSize: '12px' }}>
                                        ID: {item.id}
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

export default EvidenceList;
