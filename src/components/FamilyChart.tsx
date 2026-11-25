import { useEffect, useRef, useState } from 'react';
import { createChart, Chart, formatData } from 'family-chart';
import type { Person } from '../db/database';
import { getPerson, getSpouses, getChildren, getParents } from '../db/repository';
import { getPhotoUrl } from '../utils/fileStorage';
import 'family-chart/styles/family-chart.css';

interface FamilyChartProps {
  rootPersonId: string;
  viewMode: 'tree' | 'fan';
  onPersonClick: (person: Person) => void;
  className?: string;
}

interface SimpleNode {
  id: string;
  name: string;
  gender: 'male' | 'female';
  birthDate?: string;
  deathDate?: string;
  image?: string;
  meta?: Record<string, unknown>;
  partners: Array<{ id: string; name: string; gender: 'male' | 'female'; birthDate?: string; deathDate?: string; image?: string }>;
  children: SimpleNode[];
  parents: Array<{ id: string; name: string; gender: 'male' | 'female'; birthDate?: string; deathDate?: string; image?: string }>;
}

export function FamilyChart({ rootPersonId, viewMode, onPersonClick, className = '' }: FamilyChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // React StrictMode runs setup/cleanup twice in development. Remove any
    // renderer DOM left by a previous chart instance before creating another.
    container.replaceChildren();
    chartRef.current = createChart(container, []);
    const chart = chartRef.current;

    // Configure chart
    chart.setOrientationVertical();
    if (viewMode === 'fan') {
      chart.setOrientationHorizontal(); // radial mode
    }
    chart.setCardYSpacing(120); // level separation
    chart.setCardXSpacing(60);  // node separation
    chart.setTransitionTime(300);
    chart.setAncestryDepth(10);
    chart.setProgenyDepth(10);
    chart.setShowSiblingsOfMain(true);
    chart.setSingleParentEmptyCard(true, { label: 'Unknown' });

    // Set up person dropdown for click handling
    chart.setPersonDropdown(
      (d: any) => d.data.name,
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

  const buildSimpleTree = async (personId: string, visited = new Set<string>()): Promise<SimpleNode | null> => {
    if (visited.has(personId)) return null;
    visited.add(personId);

    const person = await getPerson(personId);
    if (!person) return null;

    const photoUrl = person.photoPath ? await getPhotoUrl(person.photoPath) : undefined;

    const nodeData: SimpleNode = {
      id: person.id,
      name: person.name,
      gender: person.gender,
      birthDate: person.birthDate,
      deathDate: person.deathDate,
      image: photoUrl,
      meta: {
        birthPlace: person.birthPlace,
        deathPlace: person.deathPlace,
        bio: person.bio
      },
      partners: [],
      children: [],
      parents: []
    };

    const [spouses, children, parents] = await Promise.all([
      getSpouses(personId),
      getChildren(personId),
      getParents(personId)
    ]);

    for (const spouse of spouses) {
      nodeData.partners.push({
        id: spouse.id,
        name: spouse.name,
        gender: spouse.gender,
        birthDate: spouse.birthDate,
        deathDate: spouse.deathDate,
        image: spouse.photoPath ? await getPhotoUrl(spouse.photoPath) : undefined
      });
    }

    for (const child of children) {
      const childNode = await buildSimpleTree(child.id, visited);
      if (childNode) nodeData.children.push(childNode);
    }

    if (parents.father) {
      nodeData.parents.push({
        id: parents.father.id,
        name: parents.father.name,
        gender: parents.father.gender,
        birthDate: parents.father.birthDate,
        deathDate: parents.father.deathDate,
        image: parents.father.photoPath ? await getPhotoUrl(parents.father.photoPath) : undefined
      });
    }
    if (parents.mother) {
      nodeData.parents.push({
        id: parents.mother.id,
        name: parents.mother.name,
        gender: parents.mother.gender,
        birthDate: parents.mother.birthDate,
        deathDate: parents.mother.deathDate,
        image: parents.mother.photoPath ? await getPhotoUrl(parents.mother.photoPath) : undefined
      });
    }

    return nodeData;
  };

  const renderChart = async () => {
    if (!chartRef.current || !isReady) return;

    try {
      const rootData = await buildSimpleTree(rootPersonId);
      if (rootData) {
        // Convert simple tree to library format using formatData
        const libraryData = formatData([rootData]);
        chartRef.current.updateData(libraryData);
        chartRef.current.updateMainId(rootPersonId);
        chartRef.current.updateTree({ initial: true, tree_position: 'main_to_middle' });
      }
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
      className={`family-chart-container ${className}`}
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