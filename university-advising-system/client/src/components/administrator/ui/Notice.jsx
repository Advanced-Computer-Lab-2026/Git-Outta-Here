import Message from '../../common/Message/Message';

/** In-page banner. Same design as every other message in the app (see <Message>). Variants: 'error' | 'success' | 'warning'. */
export default function Notice({ variant = 'error', title, children }) {
  return <Message variant={variant} title={title}>{children}</Message>;
}
