package app.pipo.widgets;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** Runs Refresher off the main thread when JobScheduler says it's time (and there is a network). */
public final class RefreshJobService extends JobService {
    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            try {
                Refresher.refresh(getApplicationContext());
            } finally {
                jobFinished(params, false);
            }
        }, "pipo-refresh").start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true; // try again later
    }
}
