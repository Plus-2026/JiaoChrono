package com.jiaochrono.calendar;
import android.app.PendingIntent;
import android.content.Intent;
import android.service.quicksettings.TileService;

public final class QuickTile extends TileService {
    @Override public void onClick(){
        super.onClick();
        Intent i=new Intent(this,Main.class).setAction("com.jiaochrono.quick").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Runnable open=()->{
            if(android.os.Build.VERSION.SDK_INT>=34)startActivityAndCollapse(PendingIntent.getActivity(this,7,i,PendingIntent.FLAG_IMMUTABLE));
            else startActivityAndCollapse(i);
        };
        if(isLocked())unlockAndRun(open);else open.run();
    }
}
