'use client';

import React from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from 'antd';

interface HistoryPoint {
    time: string;
    cpu: number;
    mem: number;
}

interface Props {
    data: HistoryPoint[];
    title?: string;
}

const HistoryChart: React.FC<Props> = ({ data, title = "Performance History" }) => {
    const times = data.map(d => new Date(d.time).toLocaleTimeString());
    const cpu = data.map(d => d.cpu);
    const mem = data.map(d => d.mem);

    const option = {
        tooltip: {
            trigger: 'axis'
        },
        legend: {
            data: ['CPU %', 'Memory %'],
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
        yAxis: {
            type: 'value',
            axisLabel: { color: '#8b949e' },
            max: 100,
            splitLine: {
                lineStyle: { color: '#30363d' }
            }
        },
        series: [
            {
                name: 'CPU %',
                type: 'line',
                stack: 'Total',
                areaStyle: { opacity: 0.2 },
                data: cpu,
                smooth: true,
                itemStyle: { color: '#52c41a' }
            },
            {
                name: 'Memory %',
                type: 'line',
                stack: 'Total',
                areaStyle: { opacity: 0.2 },
                data: mem,
                smooth: true,
                itemStyle: { color: '#1890ff' }
            }
        ]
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
