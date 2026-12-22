import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import {
  CheckCircleOutline,
  CloseCircleOutline,
  CloseOutline,
  LeftOutline,
  LoginOutline,
  LogoutOutline,
  MinusCircleOutline,
  PlusOutline,
  ReloadOutline,
  RightOutline,
  SafetyCertificateOutline,
  TeamOutline,
  UserAddOutline,
  UserOutline
} from '@ant-design/icons-angular/icons';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideNzIcons([
      CheckCircleOutline,
      CloseCircleOutline,
      CloseOutline,
      LeftOutline,
      LoginOutline,
      LogoutOutline,
      MinusCircleOutline,
      PlusOutline,
      ReloadOutline,
      RightOutline,
      SafetyCertificateOutline,
      TeamOutline,
      UserAddOutline,
      UserOutline
    ]),
    provideRouter(routes)
  ]
};
