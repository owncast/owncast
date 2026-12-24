// import { BulbOutlined, LaptopOutlined, SaveOutlined } from '@ant-design/icons';
import { Row, Col, Typography, Space, Statistic, Card, Alert, Spin } from 'antd';
import { ReactElement, ReactNode, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useTranslation } from 'next-export-i18n';
import { fetchData, FETCH_INTERVAL, API_STREAM_HEALTH_METRICS } from '../../utils/apis';
import { Chart } from '../../components/admin/Chart';
import { StreamHealthOverview } from '../../components/admin/StreamHealthOverview';

import { AdminLayout } from '../../components/layouts/AdminLayout';
import { Localization } from '../../types/localization';

// Lazy loaded components

const ClockCircleOutlined = dynamic(() => import('@ant-design/icons/ClockCircleOutlined'), {
  ssr: false,
});

const WarningOutlined = dynamic(() => import('@ant-design/icons/WarningOutlined'), {
  ssr: false,
});

const WifiOutlined = dynamic(() => import('@ant-design/icons/WifiOutlined'), {
  ssr: false,
});

interface TimedValue {
  time: Date;
  value: number;
}

interface DescriptionBoxProps {
  title: String;
  description: ReactNode;
}

const DescriptionBox = ({ title, description }: DescriptionBoxProps) => (
  <div className="description-box">
    <Typography.Title>{title}</Typography.Title>
    <Typography.Paragraph>{description}</Typography.Paragraph>
  </div>
);

const StreamHealth = () => {
  const { t } = useTranslation();
  const [errors, setErrors] = useState<TimedValue[]>([]);
  const [qualityVariantChanges, setQualityVariantChanges] = useState<TimedValue[]>([]);

  const [lowestLatency, setLowestLatency] = useState<TimedValue[]>();
  const [highestLatency, setHighestLatency] = useState<TimedValue[]>();
  const [medianLatency, setMedianLatency] = useState<TimedValue[]>([]);

  const [medianSegmentDownloadDurations, setMedianSegmentDownloadDurations] = useState<
    TimedValue[]
  >([]);
  const [maximumSegmentDownloadDurations, setMaximumSegmentDownloadDurations] = useState<
    TimedValue[]
  >([]);
  const [minimumSegmentDownloadDurations, setMinimumSegmentDownloadDurations] = useState<
    TimedValue[]
  >([]);
  const [minimumPlayerBitrate, setMinimumPlayerBitrate] = useState<TimedValue[]>([]);
  const [medianPlayerBitrate, setMedianPlayerBitrate] = useState<TimedValue[]>([]);
  const [maximumPlayerBitrate, setMaximumPlayerBitrate] = useState<TimedValue[]>([]);
  const [availableBitrates, setAvailableBitrates] = useState<number[]>([]);
  const [segmentLength, setSegmentLength] = useState(0);

  const getMetrics = async () => {
    try {
      const result = await fetchData(API_STREAM_HEALTH_METRICS);
      setErrors(result.errors);
      setQualityVariantChanges(result.qualityVariantChanges);

      setHighestLatency(result.highestLatency);
      setLowestLatency(result.lowestLatency);
      setMedianLatency(result.medianLatency);

      setMedianSegmentDownloadDurations(result.medianSegmentDownloadDuration);
      setMaximumSegmentDownloadDurations(result.maximumSegmentDownloadDuration);
      setMinimumSegmentDownloadDurations(result.minimumSegmentDownloadDuration);

      setMinimumPlayerBitrate(result.minPlayerBitrate);
      setMedianPlayerBitrate(result.medianPlayerBitrate);
      setMaximumPlayerBitrate(result.maxPlayerBitrate);

      setAvailableBitrates(result.availableBitrates);
      setSegmentLength(result.segmentLength - 0.3);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    let getStatusIntervalId = null;

    getMetrics();
    getStatusIntervalId = setInterval(getMetrics, FETCH_INTERVAL); // runs every 1 min.

    // returned function will be called on component unmount
    return () => {
      clearInterval(getStatusIntervalId);
    };
  }, []);

  const noData = (
    <div>
      <Typography.Title>{t(Localization.Admin.StreamHealth.title)}</Typography.Title>
      <Alert type="info" message={t(Localization.Admin.StreamHealth.noData)} />
      <Spin size="large">
        <div style={{ marginTop: '50px', height: '100px' }} />
      </Spin>
    </div>
  );
  if (!errors?.length) {
    return noData;
  }

  if (!medianLatency?.length) {
    return noData;
  }

  if (!medianSegmentDownloadDurations?.length) {
    return noData;
  }

  const errorChart = [
    {
      name: t(Localization.Admin.StreamHealth.seriesErrors),
      color: '#B63FFF',
      data: errors,
      pointStyle: 'crossRot',
      pointRadius: 7,
    },
    {
      name: t(Localization.Admin.StreamHealth.seriesQualityChanges),
      color: '#2087E2',
      data: qualityVariantChanges,
    },
  ];

  const latencyChart = [
    {
      name: t(Localization.Admin.StreamHealth.seriesMedianLatency),
      color: '#00FFFF',
      data: medianLatency,
    },
    {
      name: t(Localization.Admin.StreamHealth.seriesLowestLatency),
      color: '#02FD0D',
      data: lowestLatency,
    },
    {
      name: t(Localization.Admin.StreamHealth.seriesHighestLatency),
      color: '#B63FFF',
      data: highestLatency,
    },
  ];

  const segmentDownloadDurationChart = [
    {
      name: t(Localization.Admin.StreamHealth.seriesMaxDownload),
      color: '#B63FFF',
      options: { radius: 2 },
      data: maximumSegmentDownloadDurations,
    },
    {
      name: t(Localization.Admin.StreamHealth.seriesMedianDownload),
      color: '#00FFFF',
      options: { radius: 2 },
      data: medianSegmentDownloadDurations,
    },
    {
      name: t(Localization.Admin.StreamHealth.seriesMinDownload),
      color: '#02FD0D',
      options: { radius: 2 },
      data: minimumSegmentDownloadDurations,
    },
    {
      name: t(Localization.Admin.StreamHealth.seriesApproximateLimit),
      color: '#003FFF',
      data: medianSegmentDownloadDurations.map(item => ({
        time: item.time,
        value: segmentLength,
      })),
      pointStyle: 'dash' as const,
      options: { radius: 0 },
    },
  ];

  const bitrateChart = [
    {
      name: t(Localization.Admin.StreamHealth.seriesLowestSpeed),
      color: '#B63FFF',
      data: minimumPlayerBitrate,
      options: { radius: 2 },
    },
    {
      name: t(Localization.Admin.StreamHealth.seriesMedianSpeed),
      color: '#00FFFF',
      data: medianPlayerBitrate,
      options: { radius: 2 },
    },
    {
      name: t(Localization.Admin.StreamHealth.seriesMaximumSpeed),
      color: '#02FD0D',
      data: maximumPlayerBitrate,
      options: { radius: 2 },
    },
  ];

  availableBitrates.forEach(bitrate => {
    bitrateChart.push({
      name: t(Localization.Admin.StreamHealth.seriesAvailableBitrate),
      color: '#003FFF',
      data: minimumPlayerBitrate.map(item => ({
        time: item.time,
        value: bitrate,
      })),
      options: { radius: 0 },
    });
  });

  const currentSpeed = bitrateChart[0]?.data[bitrateChart[0].data.length - 1]?.value;
  const currentDownloadSeconds =
    medianSegmentDownloadDurations[medianSegmentDownloadDurations.length - 1]?.value;
  const lowestVariant = availableBitrates.reduce((bitrate1, bitrate2) =>
    bitrate1.valueOf() < bitrate2.valueOf() ? bitrate1 : bitrate2,
  );

  const latencyMedian = medianLatency[medianLatency.length - 1]?.value || 0;
  const latencyMax = highestLatency[highestLatency.length - 1]?.value || 0;
  const latencyMin = lowestLatency[lowestLatency.length - 1]?.value || 0;
  const latencyStat = (Number(latencyMax) + Number(latencyMin) + Number(latencyMedian)) / 3;

  let recentErrorCount = 0;
  const errorValueCount = errorChart[0]?.data.length || 0;
  if (errorValueCount > 5) {
    const values = errorChart[0].data.slice(-5);
    recentErrorCount = values.reduce((acc, curr) => acc + Number(curr.value), 0);
  } else {
    recentErrorCount = errorChart[0].data.reduce((acc, curr) => acc + Number(curr.value), 0);
  }
  const showStats = currentSpeed > 0 || currentDownloadSeconds > 0 || recentErrorCount > 0;
  let bitrateError = null;
  let speedError = null;

  if (currentSpeed !== 0 && currentSpeed < lowestVariant) {
    bitrateError = t(Localization.Admin.StreamHealth.lowBandwidthDescription, {
      currentSpeed,
      lowestVariant,
    });
  }

  if (currentDownloadSeconds > segmentLength) {
    speedError = t(Localization.Admin.StreamHealth.slowDownloadsDescription);
  }

  const errorStatColor = recentErrorCount > 0 ? '#B63FFF' : 'unset';
  const statStyle = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '80px',
  };
  return (
    <>
      <Typography.Title>{t(Localization.Admin.StreamHealth.title)}</Typography.Title>
      <Typography.Paragraph>{t(Localization.Admin.StreamHealth.intro)}</Typography.Paragraph>
      <Typography.Paragraph>{t(Localization.Admin.StreamHealth.introPlayers)}</Typography.Paragraph>
      <Space direction="vertical" size="middle">
        <Row justify="space-around">
          <Col style={{ width: '100%' }}>
            <StreamHealthOverview showTroubleshootButton={false} />
          </Col>
        </Row>
        <Row
          gutter={[16, 16]}
          justify="space-around"
          style={{ display: showStats ? 'flex' : 'none' }}
        >
          <Col>
            <Card type="inner">
              <div style={statStyle}>
                <Statistic
                  title={t(Localization.Admin.StreamHealth.statPlaybackSpeed)}
                  value={(currentSpeed ?? 0).toString()}
                  prefix={<WifiOutlined style={{ marginRight: '5px' }} />}
                  precision={0}
                  suffix="kbps"
                />
              </div>
            </Card>
          </Col>
          {latencyStat && (
            <Col>
              <Card type="inner">
                <div style={statStyle}>
                  <Statistic
                    title={t(Localization.Admin.StreamHealth.viewerLatency)}
                    value={latencyStat}
                    prefix={<ClockCircleOutlined style={{ marginRight: '5px' }} />}
                    precision={0}
                    suffix={t(Localization.Admin.StreamHealth.unitSeconds)}
                  />
                </div>
              </Card>
            </Col>
          )}
          <Col>
            <Card type="inner">
              <div style={statStyle}>
                <Statistic
                  title={t(Localization.Admin.StreamHealth.statErrors)}
                  value={recentErrorCount || 0}
                  valueStyle={{ color: errorStatColor }}
                  prefix={<WarningOutlined style={{ marginRight: '5px' }} />}
                  suffix=""
                />
              </div>
            </Card>
          </Col>
        </Row>

        <Card>
          <DescriptionBox
            title={t(Localization.Admin.StreamHealth.segmentTitle)}
            description={
              <>
                <Typography.Paragraph>
                  {t(Localization.Admin.StreamHealth.segmentDescription)}
                </Typography.Paragraph>
                <Typography.Paragraph>
                  {t(Localization.Admin.StreamHealth.segmentInShort)}
                </Typography.Paragraph>
              </>
            }
          />
          {speedError && (
            <Alert
              message={t(Localization.Admin.StreamHealth.slowDownloadsTitle)}
              description={speedError}
              type="error"
              showIcon
            />
          )}
          <Chart
            title="Seconds"
            dataCollections={segmentDownloadDurationChart}
            color="#FF7700"
            unit={t(Localization.Admin.StreamHealth.unitSeconds)}
            yLogarithmic
          />
        </Card>
        <Card>
          <DescriptionBox
            title={t(Localization.Admin.StreamHealth.networkTitle)}
            description={
              <>
                <Typography.Paragraph>
                  {t(Localization.Admin.StreamHealth.networkDescription)}
                </Typography.Paragraph>
                <Typography.Paragraph>
                  {t(Localization.Admin.StreamHealth.networkInShort)}
                </Typography.Paragraph>
              </>
            }
          />
          {bitrateError && (
            <Alert
              message={t(Localization.Admin.StreamHealth.lowBandwidthTitle)}
              description={bitrateError}
              type="error"
              showIcon
            />
          )}
          <Chart
            title="Lowest Player Bitrate"
            dataCollections={bitrateChart}
            color="#FF7700"
            unit="kbps"
            yLogarithmic
          />
        </Card>
        <Card>
          <DescriptionBox
            title={t(Localization.Admin.StreamHealth.errorsTitle)}
            description={
              <>
                <Typography.Paragraph>
                  {t(Localization.Admin.StreamHealth.errorsDescription)}
                </Typography.Paragraph>
                {t(Localization.Admin.StreamHealth.qualityChangesDescription)}
                <Typography.Paragraph />
              </>
            }
          />
          <Chart title="#" dataCollections={errorChart} color="#FF7700" unit="" minYValue={0} />
        </Card>
        <Card>
          <DescriptionBox
            title={t(Localization.Admin.StreamHealth.viewerLatency)}
            description={t(Localization.Admin.StreamHealth.latencyDescription)}
          />
          <Chart
            title="Seconds"
            dataCollections={latencyChart}
            color="#FF7700"
            unit={t(Localization.Admin.StreamHealth.unitSeconds)}
          />
        </Card>
      </Space>
    </>
  );
};

StreamHealth.getLayout = function getLayout(page: ReactElement) {
  return <AdminLayout page={page} />;
};

export default StreamHealth;
