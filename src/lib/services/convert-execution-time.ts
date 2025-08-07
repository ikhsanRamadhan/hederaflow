export function getExecutionTime(
    executionTime: number,
    executionUnit: "minutes" | "hours" | "days"
): { date: Date; seconds: number } {
    const unitToSeconds: Record<string, number> = {
        minutes: 60,
        hours: 3600,
        days: 86400,
    };

    const seconds = executionTime * unitToSeconds[executionUnit];
    const date = new Date(Date.now() + seconds * 1000);

    return { date, seconds };
}