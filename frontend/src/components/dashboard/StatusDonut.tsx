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
    const option = {
        tooltip: {
            trigger: 'item'
        },
        legend: {
            top: 'middle',
            left: 'right', // Legend on the right
            orient: 'vertical',
            textStyle: { color: '#8b949e' }
        },
        series: [
            {
                name: title,
                type: 'pie',
                radius: ['60%', '80%'],
                center: ['35%', '50%'], // Clean offset
                avoidLabelOverlap: false,
                label: {
                    show: total ? true : false,
                    position: 'center',
                    formatter: () => `{val|${total}}\n{lbl|Total}`,
                    rich: {
                        val: {
                            fontSize: 24,
                            fontWeight: 'bold',
                            color: '#fff'
                        },
                        lbl: {
                            fontSize: 12,
                            color: '#8b949e'
                        }
                    }
                },
                emphasis: {
                    label: {
                        show: true,
                        fontSize: 16,
                        fontWeight: 'bold'
                    }
                },
                labelLine: {
                    show: false
                },
                data: data
            }
        ]
    };

    return (
        <Card title={title} bordered={false} bodyStyle={{ padding: 10 }}>
            <ReactECharts option={option} style={{ height: '200px', width: '100%' }} />
        </Card>
    );
};

export default StatusDonut;
