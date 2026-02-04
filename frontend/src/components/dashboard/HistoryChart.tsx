'use client';

import React from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from 'antd';

interface HistoryPoint {
    time: string;
    cpu: number;
    mem: number;
    net_sent?: number;
    net_recv?: number;
}

interface Props {
    data: HistoryPoint[];
    title?: string;
}

const HistoryChart: React.FC<Props> = ({ data, title = "Performance History" }) => {
    const times = data.map(d => new Date(d.time).toLocaleTimeString());
    const cpu = data.map(d => d.cpu);
    const mem = data.map(d => d.mem);
    const netSent = data.map(d => d.net_sent ?? 0);
    const netRecv = data.map(d => d.net_recv ?? 0);
    const showNetwork = data.some(d => d.net_sent !== undefined || d.net_recv !== undefined);

    const series: any[] = [
        {
            name: 'CPU %',
            type: 'line',
            stack: 'Total',
            areaStyle: { opacity: 0.2 },
            data: cpu,
            smooth: true,
            itemStyle: { color: '#52c41a' },
            yAxisIndex: 0
        },
        {
            name: 'Memory %',
            type: 'line',
            stack: 'Total',
            areaStyle: { opacity: 0.2 },
            data: mem,
            smooth: true,
            itemStyle: { color: '#1890ff' },
            yAxisIndex: 0
        }
    ];

    if (showNetwork) {
        series.push(
            {
                name: 'Net Sent KB/s',
                type: 'line',
                data: netSent,
                smooth: true,
                yAxisIndex: 1,
                itemStyle: { color: '#faad14' }
            },
            {
                name: 'Net Recv KB/s',
                type: 'line',
                data: netRecv,
                smooth: true,
                yAxisIndex: 1,
                itemStyle: { color: '#a371f7' }
            }
        );
    }

    const option = {
        tooltip: {
            trigger: 'axis'
        },
        legend: {
            data: showNetwork
                ? ['CPU %', 'Memory %', 'Net Sent KB/s', 'Net Recv KB/s']
                : ['CPU %', 'Memory %'],
            textStyle: { color: '#8b949e' }
        },
        grid: {
            left: '3%',
            right: '4%',
            bottom: '3%',
            containLabel: true
        },
        xAxis: {
            type: 'category',
            boundaryGap: false,
            data: times,
            axisLabel: { color: '#8b949e' }
        },
        yAxis: [
            {
                type: 'value',
                axisLabel: { color: '#8b949e' },
                max: 100,
                splitLine: {
                    lineStyle: { color: '#30363d' }
                }
            },
            {
                type: 'value',
                name: 'KB/s',
                position: 'right',
                show: showNetwork,
                axisLabel: { color: '#8b949e' },
                splitLine: { show: false }
            }
        ],
        series
    };

    return (
        <Card title={title} bordered={false} bodyStyle={{ padding: 10 }}>
            {data.length > 0 ? (
                <ReactECharts option={option} style={{ height: '250px', width: '100%' }} />
            ) : (
                <div style={{ height: '250px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8b949e' }}>
                    Waiting for historical data...
                </div>
            )}
        </Card>
    );
};

export default HistoryChart;
