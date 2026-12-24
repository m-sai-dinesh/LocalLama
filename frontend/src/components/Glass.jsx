import { catchLight } from '../light.js'

/** The lit rim and the highlight that follows the pointer. Goes inside `.glass`. */
export function Light() {
  return (
    <span ref={catchLight} className="light" aria-hidden="true">
      <i className="light-sheen" />
      <span className="light-edge">
        <i />
      </span>
    </span>
  )
}

/**
 * A sheet of glass. `depth` is 'thin' for navigation, 'regular' for panels and
 * 'thick' for menus and modals. Set `layered` if a glass menu opens inside it.
 */
export default function Glass({ as: Tag = 'div', depth = 'regular', layered, className = '', children, ...rest }) {
  return (
    <Tag className={`glass ${depth} ${layered ? 'layered ' : ''}${className}`} {...rest}>
      <Light />
      {children}
    </Tag>
  )
}
