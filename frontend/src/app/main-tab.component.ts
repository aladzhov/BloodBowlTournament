import {
  Component,
  EventEmitter,
  HostListener,
  Output,
  ChangeDetectionStrategy,
  signal,
} from '@angular/core';
import { RankingEntry, Tournament } from './app-data.model';
import { getCoachCardPath } from './coach-card.data';
import { hasCoachInterview } from './coach-interviews.data';
import { standingsEntries } from './standings.data';
import { allTournaments } from './tournaments.data';

interface FeatureCard {
  title: string;
  description: string;
  details?: string[];
  imageSrc?: string;
  imageAlt?: string;
}

interface RankedEntry extends RankingEntry {
  rank: number;
  interviewed: boolean;
}

interface DatedArchiveTournament extends Tournament {
  sortDate: Date;
}

@Component({
  selector: 'app-main-tab',
  standalone: false,
  templateUrl: './main-tab.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './main-tab.component.css',
})
export class MainTabComponent {
  @Output() readonly coachInterviewSelected = new EventEmitter<string>();

  readonly featureCards: FeatureCard[] = [
    {
      title: 'The Cup',
      description:
        'Battle for Bulgaria! Every tournament, every match counts. Every win brings the Crown closer!',
    },
    {
      title: 'The Points',
      description: 'Top 10 finishers bag the points',
      details: ['Tournament winners get one bonus', 'Tie-breaks: Touchdowns and then broken bones'],
    },
    {
      title: 'The Prize',
      description: 'One Champion, one Prize, one Legendary Ball:',
      imageSrc: '/tomy-prize.jpg',
      imageAlt: 'Blood Bowl plush',
    },
  ];

  readonly title = 'Bulgarian Blood Bowl Cup';
  readonly season = new Date().getFullYear().toString();
  readonly standingsYears = [2026, 2027];
  readonly selectedStandingsYear = signal(this.getInitialStandingsYear());

  readonly standingsEntries = standingsEntries;
  readonly allTournaments = allTournaments;

  selectedFeatureImage: Pick<FeatureCard, 'title' | 'imageSrc' | 'imageAlt'> | null = null;

  selectStandingsYear(year: number): void {
    if (this.standingsYears.includes(year)) {
      this.selectedStandingsYear.set(year);
    }
  }

  onStandingsTabKeydown(event: KeyboardEvent, year: number): void {
    const currentIndex = this.standingsYears.indexOf(year);
    let nextIndex: number;

    switch (event.key) {
      case 'ArrowRight':
        nextIndex = (currentIndex + 1) % this.standingsYears.length;
        break;
      case 'ArrowLeft':
        nextIndex = (currentIndex - 1 + this.standingsYears.length) % this.standingsYears.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = this.standingsYears.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    this.selectStandingsYear(this.standingsYears[nextIndex]);
    (event.currentTarget as HTMLButtonElement).parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      .item(nextIndex)
      ?.focus();
  }

  private getInitialStandingsYear(): number {
    const currentYear = new Date().getFullYear();
    return this.standingsYears.filter((year) => year <= currentYear).at(-1) ?? this.standingsYears[0];
  }

  get standings(): RankedEntry[] {
    return [...this.standingsEntries]
      .sort((left, right) => {
        if (right.points !== left.points) {
          return right.points - left.points;
        }

        if (right.touchdowns !== left.touchdowns) {
          return right.touchdowns - left.touchdowns;
        }

        return right.casualties - left.casualties;
      })
      .map((entry, index) => ({
        ...entry,
        rank: index + 1,
        interviewed: hasCoachInterview(entry.coach),
      }));
  }

  getFlagEmoji(countryCode: string): string {
    const normalized = countryCode.trim().toUpperCase();

    if (!/^[A-Z]{2}$/.test(normalized)) {
      return '🏳️';
    }

    return String.fromCodePoint(...[...normalized].map((char) => 127397 + char.charCodeAt(0)));
  }

  openCoachInterview(coach: string): void {
    if (!hasCoachInterview(coach)) {
      return;
    }

    this.coachInterviewSelected.emit(coach);
  }

  coachInterviewHref(coach: string): string {
    return getCoachCardPath(coach);
  }

  onCoachInterviewLinkClick(event: MouseEvent, coach: string): void {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();
    this.openCoachInterview(coach);
  }

  openExternal(url: string): void {
    if (!url) {
      return;
    }

    window.open(url, '_blank', 'noopener,noreferrer');
  }

  openFeatureImage(feature: FeatureCard): void {
    if (!feature.imageSrc) {
      return;
    }

    this.selectedFeatureImage = {
      title: feature.title,
      imageSrc: feature.imageSrc,
      imageAlt: feature.imageAlt,
    };
  }

  closeFeatureImage(): void {
    this.selectedFeatureImage = null;
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.selectedFeatureImage) {
      this.closeFeatureImage();
    }
  }

  get upcomingTournaments(): Tournament[] {
    const today = this.startOfDay(new Date());

    return this.allTournaments
      .map((tournament) => this.withSortDate(tournament))
      .filter((tournament) => tournament.sortDate >= today)
      .sort((left, right) => left.sortDate.getTime() - right.sortDate.getTime())
      .map(({ sortDate: _, ...tournament }) => tournament);
  }

  get pastTournaments(): Tournament[] {
    const today = this.startOfDay(new Date());

    return this.allTournaments
      .map((tournament) => this.withSortDate(tournament))
      .filter((tournament) => tournament.sortDate < today)
      .sort((left, right) => right.sortDate.getTime() - left.sortDate.getTime())
      .map(({ sortDate: _, ...tournament }) => tournament);
  }

  get latestTrackedPastTournament(): Tournament | null {
    const today = this.startOfDay(new Date());

    return (
      this.allTournaments
        .map((tournament) => this.withSortDate(tournament))
        .filter((tournament) => tournament.tracked && tournament.sortDate < today)
        .sort((left, right) => right.sortDate.getTime() - left.sortDate.getTime())
        .map(({ sortDate: _, ...tournament }) => tournament)[0] ?? null
    );
  }

  private withSortDate(tournament: Tournament): DatedArchiveTournament {
    return {
      ...tournament,
      sortDate: this.parseArchiveTournamentDate(tournament.dates),
    };
  }

  private parseArchiveTournamentDate(value: string): Date {
    const directDate = this.tryCreateDate(value);
    if (directDate) {
      return directDate;
    }

    const monthYearMatch = value.match(/(?:TBD\s+)?([A-Za-z]+)\s+(\d{4})/i);
    if (monthYearMatch) {
      const monthIndex = this.monthIndex(monthYearMatch[1]);
      const year = Number(monthYearMatch[2]);

      if (monthIndex >= 0) {
        return new Date(year, monthIndex, 1);
      }
    }

    return new Date(0);
  }

  private tryCreateDate(value: string): Date | null {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : this.startOfDay(parsed);
  }

  private monthIndex(month: string): number {
    return [
      'january',
      'february',
      'march',
      'april',
      'may',
      'june',
      'july',
      'august',
      'september',
      'october',
      'november',
      'december',
    ].indexOf(month.toLowerCase());
  }

  private startOfDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  protected readonly hasCoachInterview = hasCoachInterview;
}
