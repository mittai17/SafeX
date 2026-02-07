'use client';

import React from 'react';
import ReactECharts from 'echarts-for-react';
import { Card } from 'antd';

interface Props {
    data: { value: number; name: string; itemStyle?: { color: string } }[];
    title: string;
    total?: number;
}

const StatusDonut: React.FC<Props> = ({ data, title, total }) => {
    const totalVal = total ?? data.reduce((s, d) => s + d.value, 0);
    const isEmpty = !data?.length || totalVal === 0;
    const option = {
        tooltip: {
            trigger: 'item'
        },
        legend: {
            top: 'middle',
            left: 'right',
            orient: 'vertical',
            textStyle: { color: '#8b949e' },
            show: !isEmpty
        },
        series: [
            {
                name: title,
                type: 'pie',
                radius: ['60%', '80%'],
                center: ['35%', '50%'],
                avoidLabelOverlap: false,
                label: {
                    show: true,
                    position: 'center',
                    formatter: () => isEmpty
                        ? `{val|0}\n{lbl|No data}`
                        : `{val|${totalVal}}\n{lbl|Total}`,
                    rich: {
                        val: {
                            fontSize: 24,
                            fontWeight: 'bold',
                            color: '#8b949e'
                        },
                        lbl: {
                            fontSize: 12,
                            color: '#8b949e'
                        }
                    }
                },
                emphasis: {
                    label: { show: true, fontSize: 16, fontWeight: 'bold' }
                },
                labelLine: { show: false },
                data: isEmpty ? [{ value: 1, name: '—', itemStyle: { color: '#21262d' } }] : data
            }
        ]
    };

    return (
        <Card title={title} variant="borderless" styles={{ body: { padding: 10 } }}>
            <ReactECharts option={option} style={{ height: '200px', width: '100%' }} />
        </Card>
    );
};

export default StatusDonut;
