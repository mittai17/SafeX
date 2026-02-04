'use client';

import React from 'react';
import { Card, Table, Tag } from 'antd';
import { CloseCircleOutlined, WarningOutlined, CheckCircleOutlined, QuestionCircleOutlined } from '@ant-design/icons';

const columns = [
    {
        title: '',
        dataIndex: 'status',
        key: 'status',
        width: 30,
        render: (_: any, record: any) => {
            if (record.alarms > 50) return <CloseCircleOutlined style={{ color: '#f5222d' }} />;
            if (record.problematic > 0) return <WarningOutlined style={{ color: '#faad14' }} />;
            return <CheckCircleOutlined style={{ color: '#52c41a' }} />;
        }
    },
    {
        title: 'Name',
        dataIndex: 'type',
        key: 'type',
    },
    {
        title: 'Alarms',
        dataIndex: 'alarms',
        key: 'alarms',
        align: 'center' as const,
    },
    {
        title: 'Devices',
        dataIndex: 'devices',
        key: 'devices',
        align: 'center' as const,
    },
    {
        title: 'Problematic',
        dataIndex: 'problematic',
        key: 'problematic',
        align: 'center' as const,
        render: (val: number) => val > 0 ? <span style={{ color: '#f5222d' }}>{val}</span> : val,
    },
];

const InfrastructureTable = ({ data }: { data: any[] }) => {
    return (
        <Card title="Infrastructure Snapshot" bordered={false} bodyStyle={{ padding: 0 }}>
            <Table
                dataSource={data}
                columns={columns}
                pagination={false}
                size="small"
                rowKey="type"
            />
        </Card>
    );
};

export default InfrastructureTable;
