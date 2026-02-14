
import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';

interface RiskGaugeProps {
  score: number;
}

const RiskGauge: React.FC<RiskGaugeProps> = ({ score }) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current) return;

    const width = 300;
    const height = 180;
    const radius = Math.min(width, height * 2) / 2 - 20;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    const g = svg.append("g")
      .attr("transform", `translate(${width / 2}, ${height - 20})`);

    const arc = d3.arc<any>()
      .innerRadius(radius - 20)
      .outerRadius(radius)
      .startAngle(-Math.PI / 2)
      .endAngle(Math.PI / 2);

    // Background track
    g.append("path")
      .attr("d", arc)
      .attr("fill", "#e2e8f0");

    // Color gradient based on score zones
    const colorScale = d3.scaleThreshold<number, string>()
      .domain([40, 60, 80])
      .range(["#22c55e", "#eab308", "#f97316", "#ef4444"]); // Low, Medium, High, Critical

    // Foreground indicator arc
    const progressArc = d3.arc<any>()
      .innerRadius(radius - 20)
      .outerRadius(radius)
      .startAngle(-Math.PI / 2)
      .endAngle((-Math.PI / 2) + (Math.PI * (score / 100)));

    g.append("path")
      .attr("d", progressArc)
      .attr("fill", colorScale(score));

    // Needle or Text? Let's use clean text in center
    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", -20)
      .attr("class", "text-4xl font-bold")
      .style("fill", colorScale(score))
      .text(Math.round(score));

    g.append("text")
      .attr("text-anchor", "middle")
      .attr("y", 5)
      .attr("class", "text-sm text-slate-500 font-medium")
      .text("RISK SCORE");

  }, [score]);

  return (
    <div className="flex justify-center items-center">
      <svg ref={svgRef} width="300" height="180"></svg>
    </div>
  );
};

export default RiskGauge;
