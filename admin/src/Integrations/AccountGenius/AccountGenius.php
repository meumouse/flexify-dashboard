<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\AccountGenius;

use MeuMouse\Flexify_Dashboard\Users\ProfileFields;

defined('ABSPATH') || exit;

/**
 * Class AccountGenius
 *
 * Shows the profile fields of this plugin in the customer panel of Account Genius, so what the
 * customer fills in there is what the staff reads on the users screen, and the other way around.
 *
 * Nothing here runs without Account Genius: the filter is its own, and it is the one calling.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\AccountGenius
 * @author MeuMouse.com
 */
class AccountGenius {

	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_filter( 'Account_Genius/Ui/View/account', array( $this, 'add_profile_fields' ), 10, 2 );
	}


	/**
	 * Add a card with the fields the customer fills in, under their personal information.
	 *
	 * The form posts to the same route the users screen saves through.
	 *
	 * @since 2.1.0
	 * @param \MeuMouse\Account_Genius\Ui\View_Manifest $view Sections of the account view.
	 * @param array                                     $context `user_id`, `preview`.
	 * @return \MeuMouse\Account_Genius\Ui\View_Manifest
	 */
	public function add_profile_fields( $view, $context = array() ) {
		$user_id = isset( $context['user_id'] ) ? absint( $context['user_id'] ) : get_current_user_id();
		$ui = '\MeuMouse\Account_Genius\Ui\Ui';

		if ( ! $user_id || ! is_object( $view ) || ! method_exists( $view, 'insert' ) || ! class_exists( $ui ) ) {
			return $view;
		}

		$fields = array_map( array( $this, 'form_field' ), ProfileFields::for_user( $user_id, true ) );

		if ( ! $fields ) {
			return $view;
		}

		$form = $ui::form( $fields, __( 'Save changes', 'flexify-dashboard' ), array( 'columns' => 2 ) )->action(
			$ui::request(
				'POST',
				'flexify-dashboard/v1/users/' . $user_id . '/fields',
				array(
					'then'    => 'reload',
					'success' => __( 'Profile updated', 'flexify-dashboard' ),
				)
			)
		);

		$view->insert( $ui::card( array( 'title' => __( 'Additional information', 'flexify-dashboard' ) ), array( $form ) ), array( 'after' => 'personal' ), 'flexify-profile-fields' );

		return $view;
	}


	/**
	 * One of our fields as the form of Account Genius takes it.
	 *
	 * @since 2.1.0
	 * @param array $field Field with its value.
	 * @return array
	 */
	private function form_field( array $field ) {
		$shaped = array(
			'key'         => $field['key'],
			'type'        => $field['type'],
			'label'       => $field['label'],
			'hint'        => $field['hint'],
			'placeholder' => $field['placeholder'],
			'required'    => $field['required'],
		);

		if ( 'toggle' === $field['type'] ) {
			$shaped['checked'] = (bool) $field['value'];
		} else {
			$shaped['value'] = $field['value'];
		}

		if ( 'select' === $field['type'] ) {
			$shaped['options'] = $field['options'];
		}

		return $shaped;
	}
}
