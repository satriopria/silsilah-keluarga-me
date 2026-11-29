import { useEffect, useRef, useState } from 'react';
import { createChart, Chart, formatData } from 'family-chart';
import type { Person } from '../db/database';
import { getAllPersons, getPerson } from '../db/repository';
import { getPhotoUrl } from '../utils/fileStorage';
import 'family-chart/styles/family-chart.css';

interface FamilyChartProps {
  rootPersonId: string;
  viewMode: 'tree' | 'fan';
  onPersonClick: (person: Person) => void;
  className?: string;
}

export function FamilyChart({ rootPersonId, viewMode, onPersonClick, className = '' }: FamilyChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.replaceChildren();
    chartRef.current = createChart(container, []);
    const chart = chartRef.current;

    chart.setOrientationVertical();
    if (viewMode === 'fan') {
      chart.setOrientationHorizontal();
    }
    chart.setCardYSpacing(120);
    chart.setCardXSpacing(60);
    chart.setTransitionTime(300);
    // Do not cap ancestry/progeny depth: family-chart's default is unlimited.
    chart.setShowSiblingsOfMain(true);
    chart.setSingleParentEmptyCard(false);
    chart.setSingleParentEmptyCard(true, { label: 'Unknown' });

    chart.setCardHtml()
      .setCardDim({ w: 220, h: 100, img_w: 60, img_h: 60, img_x: 5, img_y: 5, text_x: 75, text_y: 15 })
      .setCardDisplay([
        (d: any) => d.data?.name ?? d.data?.data?.name ?? 'Tanpa nama',
        (d: any) => d.data?.birthDate ?? d.data?.data?.birthDate ? `Lahir: ${d.data?.birthDate ?? d.data?.data?.birthDate}` : ''
      ]);

    chart.setPersonDropdown(
      (d: any) => d.data?.name ?? d.data?.data?.name ?? 'Tanpa nama',
      {
        onSelect: (personId: string) => {
          getPerson(personId).then(person => {
            if (person) onPersonClick(person);
          });
        }
      }
    );

    setIsReady(true);

    return () => {
      chartRef.current = null;
      container.replaceChildren();
      setIsReady(false);
    };
  }, [viewMode, onPersonClick]);

  const renderChart = async () => {
    if (!chartRef.current || !isReady) return;

    try {
      const persons = await getAllPersons();
      if (persons.length === 0) return;

      const chartData = await Promise.all(persons.map(async p => {
        const photoUrl = p.photoPath ? await getPhotoUrl(p.photoPath) : undefined;
        return {
          id: p.id,
          data: {
            id: p.id,
            gender: p.gender === 'male' ? 'M' : 'F',
            name: p.name,
            birthDate: p.birthDate,
            deathDate: p.deathDate,
            avatar: photoUrl,
            image: photoUrl,
            bio: p.bio,
            birthPlace: p.birthPlace,
            deathPlace: p.deathPlace
          },
          rels: {
            parents: [p.fatherId, p.motherId].filter(Boolean) as string[],
            spouses: p.spouseId ? [p.spouseId] : [],
            children: p.childIds
          }
        };
      }));

      const libraryData = formatData(chartData);
      chartRef.current.updateData(libraryData);
      chartRef.current.updateMainId(rootPersonId);
      chartRef.current.updateTree({ initial: true, tree_position: 'main_to_middle' });
    } catch (error) {
      console.error('Failed to render chart:', error);
    }
  };

  useEffect(() => {
    renderChart();
  }, [rootPersonId, viewMode, isReady]);

  return (
    <div
      ref={containerRef}
      className={`f3 family-chart-container ${className}`}
      style={{ width: '100%', height: '100%', minHeight: '600px' }}
    />
  );
}

export function FamilyChartControls({ onExport, onCenter, onResetZoom }: {
  onExport: () => void;
  onCenter: () => void;
  onResetZoom: () => void;
}) {
  return (
    <div className="family-chart-controls" style={{
      position: 'absolute',
      top: 16,
      right: 16,
      display: 'flex',
      gap: 8,
      zIndex: 10
    }}>
      <button onClick={onCenter} className="btn btn-secondary" title="Pusatkan">🎯</button>
      <button onClick={onResetZoom} className="btn btn-secondary" title="Reset Zoom">🔍</button>
      <button onClick={onExport} className="btn btn-primary" title="Export PNG">📷</button>
    </div>
  );
}