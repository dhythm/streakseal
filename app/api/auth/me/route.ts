import { handle, withRequestUser } from '../../../../lib/api-helpers';
import store from '../../../../lib/store';

export function GET(request: Request) {
  return handle(() => withRequestUser(request, () => store.me()));
}
